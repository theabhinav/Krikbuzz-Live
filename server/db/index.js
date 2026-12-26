import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import { config } from '../config/index.js';
import { DEMO_MATCH_META } from '../services/cricket.js';

let dbInstance = null;

export function createDatabase(dbPath = config.dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA busy_timeout = 5000;');

  migrate(db);
  seedDefaults(db);
  return db;
}

export function getDb() {
  if (!dbInstance) {
    dbInstance = createDatabase(config.dbPath);
  }
  return dbInstance;
}

export function setDbForTesting(db) {
  dbInstance = db;
}

function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      series TEXT NOT NULL,
      format TEXT NOT NULL,
      venue TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('upcoming', 'live', 'innings_break', 'completed')),
      team_a_code TEXT NOT NULL,
      team_a_name TEXT NOT NULL,
      team_a_color TEXT NOT NULL,
      team_b_code TEXT NOT NULL,
      team_b_name TEXT NOT NULL,
      team_b_color TEXT NOT NULL,
      max_overs INTEGER NOT NULL DEFAULT 20,
      toss_text TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS balls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      innings INTEGER NOT NULL,
      over_num INTEGER NOT NULL,
      ball_in_over INTEGER NOT NULL,
      over_label TEXT NOT NULL,
      is_legal INTEGER NOT NULL DEFAULT 1,
      batter TEXT NOT NULL,
      non_striker TEXT NOT NULL,
      bowler TEXT NOT NULL,
      runs_batter INTEGER NOT NULL DEFAULT 0,
      extras INTEGER NOT NULL DEFAULT 0,
      extra_type TEXT,
      total_runs INTEGER NOT NULL DEFAULT 0,
      is_wicket INTEGER NOT NULL DEFAULT 0,
      dismissal_type TEXT,
      dismissed_batter TEXT,
      fielder TEXT,
      event_code TEXT NOT NULL,
      raw_summary TEXT NOT NULL,
      commentary TEXT,
      commentary_source TEXT,
      shot_zone TEXT,
      timestamp TEXT NOT NULL,
      UNIQUE(match_id, seq),
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls(match_id, seq);
    CREATE INDEX IF NOT EXISTS idx_balls_match_innings_over ON balls(match_id, innings, over_num);

    CREATE TABLE IF NOT EXISTS predictions (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      innings INTEGER NOT NULL,
      over_num INTEGER NOT NULL,
      bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
      actual_runs INTEGER,
      actual_bucket TEXT,
      points_awarded INTEGER,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'scored')),
      created_at TEXT NOT NULL,
      scored_at TEXT,
      UNIQUE(match_id, user_id, innings, over_num),
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_predictions_match_over ON predictions(match_id, innings, over_num);
    CREATE INDEX IF NOT EXISTS idx_predictions_match_user ON predictions(match_id, user_id);

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_chat_match_time ON chat_messages(match_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS innings_summaries (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL,
      innings INTEGER NOT NULL,
      batting_team TEXT NOT NULL,
      score_line TEXT NOT NULL,
      headline TEXT NOT NULL,
      highlights_json TEXT NOT NULL,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(match_id, innings),
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS social_circles (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL,
      name TEXT NOT NULL,
      invite_code TEXT NOT NULL UNIQUE,
      creator_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
      FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_circles_match ON social_circles(match_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS social_circle_members (
      circle_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      joined_at TEXT NOT NULL,
      PRIMARY KEY (circle_id, user_id),
      FOREIGN KEY (circle_id) REFERENCES social_circles(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_circle_members_user ON social_circle_members(user_id);

    CREATE TABLE IF NOT EXISTS social_circle_messages (
      id TEXT PRIMARY KEY,
      circle_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (circle_id) REFERENCES social_circles(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_circle_msgs_time ON social_circle_messages(circle_id, created_at DESC);
  `);
}

function seedDefaults(db) {
  const now = new Date().toISOString();

  // Seed admin user (never accessible via public signup role elevation)
  // If ADMIN_PASSWORD is explicitly configured in env and differs from stored hash, sync it on startup.
  const existingAdmin = db
    .prepare('SELECT id, password_hash, role FROM users WHERE email = ?')
    .get(config.adminEmail);
  if (!existingAdmin) {
    const hash = bcrypt.hashSync(config.adminPassword, 10);
    db.prepare(
      `INSERT INTO users (id, email, name, password_hash, role, created_at)
       VALUES (?, ?, ?, ?, 'admin', ?)`
    ).run(crypto.randomUUID(), config.adminEmail, config.adminName, hash, now);
  } else if (
    process.env.ADMIN_PASSWORD &&
    (!bcrypt.compareSync(config.adminPassword, existingAdmin.password_hash) ||
      existingAdmin.role !== 'admin')
  ) {
    const hash = bcrypt.hashSync(config.adminPassword, 10);
    db.prepare('UPDATE users SET password_hash = ?, role = ? WHERE id = ?').run(
      hash,
      'admin',
      existingAdmin.id
    );
  }

  // Seed a demo match with id "demo" (required by contract)
  const existingDemo = db
    .prepare('SELECT id FROM matches WHERE id = ?')
    .get(DEMO_MATCH_META.id);
  if (!existingDemo) {
    db.prepare(
      `INSERT INTO matches (
        id, title, series, format, venue, status,
        team_a_code, team_a_name, team_a_color,
        team_b_code, team_b_name, team_b_color,
        max_overs, toss_text, metadata_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'live', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      DEMO_MATCH_META.id,
      DEMO_MATCH_META.title,
      DEMO_MATCH_META.series,
      DEMO_MATCH_META.format,
      DEMO_MATCH_META.venue,
      DEMO_MATCH_META.teamA.code,
      DEMO_MATCH_META.teamA.name,
      DEMO_MATCH_META.teamA.color,
      DEMO_MATCH_META.teamB.code,
      DEMO_MATCH_META.teamB.name,
      DEMO_MATCH_META.teamB.color,
      DEMO_MATCH_META.maxOvers,
      DEMO_MATCH_META.tossText,
      JSON.stringify({
        squads: DEMO_MATCH_META.squads,
        bowlers: DEMO_MATCH_META.bowlers,
      }),
      now,
      now
    );
  }

  // Seed a friendly second fixture so the match switcher feels rich
  const secondId = 'ind-eng-classic';
  const existingSecond = db
    .prepare('SELECT id FROM matches WHERE id = ?')
    .get(secondId);
  if (!existingSecond) {
    db.prepare(
      `INSERT INTO matches (
        id, title, series, format, venue, status,
        team_a_code, team_a_name, team_a_color,
        team_b_code, team_b_name, team_b_color,
        max_overs, toss_text, metadata_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'upcoming', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      secondId,
      'India vs England — 2nd T20I',
      'Bilateral T20I Series 2026',
      'T20I',
      'Eden Gardens, Kolkata',
      'IND',
      'India',
      '#10B981',
      'ENG',
      'England',
      '#3B82F6',
      20,
      'Toss at 18:30 IST • Pitch favours seamers under lights',
      JSON.stringify({
        squads: DEMO_MATCH_META.squads,
        bowlers: DEMO_MATCH_META.bowlers,
      }),
      now,
      now
    );
  }
}

export function mapBallRow(row) {
  if (!row) return null;
  return {
    seq: row.seq,
    matchId: row.match_id,
    innings: row.innings,
    over: row.over_num,
    ballInOver: row.ball_in_over,
    overLabel: row.over_label,
    isLegal: Boolean(row.is_legal),
    batter: row.batter,
    nonStriker: row.non_striker,
    bowler: row.bowler,
    runsBatter: row.runs_batter,
    extras: row.extras,
    extraType: row.extra_type || null,
    runs: row.total_runs,
    totalRuns: row.total_runs,
    isWicket: Boolean(row.is_wicket),
    dismissalType: row.dismissal_type || null,
    dismissedBatter: row.dismissed_batter || null,
    fielder: row.fielder || null,
    eventCode: row.event_code,
    rawSummary: row.raw_summary,
    commentary: row.commentary || null,
    commentarySource: row.commentary_source || null,
    shotZone: row.shot_zone || null,
    timestamp: row.timestamp,
  };
}

export function getMatchRow(db, matchId) {
  return db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId);
}

export function getBallsSince(db, matchId, sinceSeq = 0) {
  const safeSince = Number.isFinite(Number(sinceSeq)) ? Math.max(0, Math.floor(Number(sinceSeq))) : 0;
  const rows = db
    .prepare('SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC')
    .all(matchId, safeSince);
  return rows.map(mapBallRow);
}

export function getAllMatchBalls(db, matchId) {
  const rows = db
    .prepare('SELECT * FROM balls WHERE match_id = ? ORDER BY seq ASC')
    .all(matchId);
  return rows.map(mapBallRow);
}

export function getLastSeq(db, matchId) {
  const row = db
    .prepare('SELECT COALESCE(MAX(seq), 0) AS max_seq FROM balls WHERE match_id = ?')
    .get(matchId);
  return row ? Number(row.max_seq) : 0;
}

export function getInningsSummaries(db, matchId) {
  const rows = db
    .prepare('SELECT * FROM innings_summaries WHERE match_id = ? ORDER BY innings ASC')
    .all(matchId);
  return rows.map((r) => ({
    id: r.id,
    matchId: r.match_id,
    innings: r.innings,
    battingTeam: r.batting_team,
    scoreLine: r.score_line,
    headline: r.headline,
    highlights: JSON.parse(r.highlights_json),
    source: r.source,
    createdAt: r.created_at,
  }));
}
