import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { DEMO_MATCH_META } from './cricket.js';

let dbInstance = null;
let initPromise = null;

/**
 * Converts `?` positional SQL placeholders into Postgres `$1, $2, ...`
 * while preserving single-quoted string literals.
 */
function toPgPlaceholders(sql) {
  let index = 0;
  let inSingle = false;
  let out = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingle && sql[i + 1] === "'") {
        out += "'";
        i++;
      } else {
        inSingle = !inSingle;
      }
      continue;
    }
    if (ch === '?' && !inSingle) {
      index += 1;
      out += `$${index}`;
    } else {
      out += ch;
    }
  }
  return out;
}

class SqliteAdapter {
  constructor(sqliteDb) {
    this.dialect = 'sqlite';
    this.raw = sqliteDb;
  }

  async exec(sql) {
    this.raw.exec(sql);
  }

  async get(sql, params = []) {
    return this.raw.prepare(sql).get(...params) ?? null;
  }

  async all(sql, params = []) {
    return this.raw.prepare(sql).all(...params);
  }

  async run(sql, params = []) {
    const info = this.raw.prepare(sql).run(...params);
    return { changes: Number(info?.changes ?? 0) };
  }

  async close() {
    this.raw.close();
  }
}

class PostgresAdapter {
  constructor(pool) {
    this.dialect = 'postgres';
    this.pool = pool;
  }

  async exec(sql) {
    await this.pool.query(sql);
  }

  async get(sql, params = []) {
    const { rows } = await this.pool.query(toPgPlaceholders(sql), params);
    return rows[0] ?? null;
  }

  async all(sql, params = []) {
    const { rows } = await this.pool.query(toPgPlaceholders(sql), params);
    return rows;
  }

  async run(sql, params = []) {
    const res = await this.pool.query(toPgPlaceholders(sql), params);
    return { changes: Number(res.rowCount ?? 0) };
  }

  async close() {
    await this.pool.end();
  }
}

async function migrateSqlite(db) {
  await db.exec(`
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
  `);
}

async function migratePostgres(db) {
  await db.exec(`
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
      id BIGSERIAL PRIMARY KEY,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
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
      UNIQUE(match_id, seq)
    );

    CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls(match_id, seq);
    CREATE INDEX IF NOT EXISTS idx_balls_match_innings_over ON balls(match_id, innings, over_num);

    CREATE TABLE IF NOT EXISTS predictions (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      innings INTEGER NOT NULL,
      over_num INTEGER NOT NULL,
      bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
      actual_runs INTEGER,
      actual_bucket TEXT,
      points_awarded INTEGER,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'scored')),
      created_at TEXT NOT NULL,
      scored_at TEXT,
      UNIQUE(match_id, user_id, innings, over_num)
    );

    CREATE INDEX IF NOT EXISTS idx_predictions_match_over ON predictions(match_id, innings, over_num);
    CREATE INDEX IF NOT EXISTS idx_predictions_match_user ON predictions(match_id, user_id);

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_chat_match_time ON chat_messages(match_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS innings_summaries (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      innings INTEGER NOT NULL,
      batting_team TEXT NOT NULL,
      score_line TEXT NOT NULL,
      headline TEXT NOT NULL,
      highlights_json TEXT NOT NULL,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(match_id, innings)
    );
  `);
}

async function seedDefaults(db) {
  const now = new Date().toISOString();

  // Seed admin user (never accessible via public signup role elevation)
  const existingAdmin = await db.get('SELECT id FROM users WHERE email = ?', [
    config.adminEmail,
  ]);
  if (!existingAdmin) {
    const hash = await bcrypt.hash(config.adminPassword, 10);
    await db.run(
      `INSERT INTO users (id, email, name, password_hash, role, created_at)
       VALUES (?, ?, ?, ?, 'admin', ?)
       ON CONFLICT (email) DO NOTHING`,
      [crypto.randomUUID(), config.adminEmail, config.adminName, hash, now]
    );
  }

  // Seed a demo match with id "demo" (required by contract)
  const existingDemo = await db.get('SELECT id FROM matches WHERE id = ?', [
    DEMO_MATCH_META.id,
  ]);
  if (!existingDemo) {
    await db.run(
      `INSERT INTO matches (
        id, title, series, format, venue, status,
        team_a_code, team_a_name, team_a_color,
        team_b_code, team_b_name, team_b_color,
        max_overs, toss_text, metadata_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'live', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO NOTHING`,
      [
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
        now,
      ]
    );
  }

  // Seed a friendly second fixture so the match switcher feels rich
  const secondId = 'ind-eng-classic';
  const existingSecond = await db.get('SELECT id FROM matches WHERE id = ?', [
    secondId,
  ]);
  if (!existingSecond) {
    await db.run(
      `INSERT INTO matches (
        id, title, series, format, venue, status,
        team_a_code, team_a_name, team_a_color,
        team_b_code, team_b_name, team_b_color,
        max_overs, toss_text, metadata_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'upcoming', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO NOTHING`,
      [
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
        now,
      ]
    );
  }
}

export async function createDatabase(dbPath = config.dbPath) {
  const { DatabaseSync } = await import('node:sqlite');
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const raw = new DatabaseSync(dbPath);
  raw.exec('PRAGMA journal_mode = WAL;');
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec('PRAGMA synchronous = NORMAL;');
  raw.exec('PRAGMA busy_timeout = 5000;');

  const adapter = new SqliteAdapter(raw);
  await migrateSqlite(adapter);
  await seedDefaults(adapter);
  return adapter;
}

export async function createPostgresDatabase(connectionString = config.databaseUrl) {
  const pgModule = await import('pg');
  const Pool = pgModule.Pool || pgModule.default?.Pool;
  const needsSsl =
    !/localhost|127\.0\.0\.1/i.test(connectionString) ||
    /sslmode=require/i.test(connectionString);

  const pool = new Pool({
    connectionString,
    max: config.isVercel ? 5 : 10,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  });

  if (config.isVercel) {
    try {
      const { attachDatabasePool } = await import('@vercel/functions');
      attachDatabasePool(pool);
    } catch {
      // Optional helper if available on Fluid Compute
    }
  }

  const adapter = new PostgresAdapter(pool);
  await migratePostgres(adapter);
  await seedDefaults(adapter);
  return adapter;
}

export async function getDb() {
  if (dbInstance) return dbInstance;
  if (!initPromise) {
    initPromise = (async () => {
      if (config.databaseUrl) {
        console.log('[db] Connecting to PostgreSQL...');
        dbInstance = await createPostgresDatabase(config.databaseUrl);
        console.log('[db] PostgreSQL ready (migrations + seed complete).');
      } else {
        if (config.isVercel) {
          console.warn(
            '[db] WARNING: DATABASE_URL is not set on Vercel! Using ephemeral /tmp SQLite fallback. Connect Neon Postgres in Vercel Storage for persistent storage.'
          );
        }
        dbInstance = await createDatabase(config.dbPath);
      }
      return dbInstance;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export function getStorageStatus() {
  if (dbInstance) {
    return {
      dialect: dbInstance.dialect,
      persistent: dbInstance.dialect === 'postgres' || !config.isVercel,
    };
  }
  return {
    dialect: config.databaseUrl ? 'postgres' : 'sqlite',
    persistent: Boolean(config.databaseUrl) || !config.isVercel,
  };
}

export function setDbForTesting(db) {
  dbInstance = db;
  initPromise = db ? Promise.resolve(db) : null;
}

export function mapBallRow(row) {
  if (!row) return null;
  return {
    seq: Number(row.seq),
    matchId: row.match_id,
    innings: Number(row.innings),
    over: Number(row.over_num),
    ballInOver: Number(row.ball_in_over),
    overLabel: row.over_label,
    isLegal: Boolean(Number(row.is_legal)),
    batter: row.batter,
    nonStriker: row.non_striker,
    bowler: row.bowler,
    runsBatter: Number(row.runs_batter),
    extras: Number(row.extras),
    extraType: row.extra_type || null,
    runs: Number(row.total_runs),
    totalRuns: Number(row.total_runs),
    isWicket: Boolean(Number(row.is_wicket)),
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

export async function getMatchRow(db, matchId) {
  return db.get('SELECT * FROM matches WHERE id = ?', [matchId]);
}

export async function getBallsSince(db, matchId, sinceSeq = 0) {
  const safeSince = Number.isFinite(Number(sinceSeq))
    ? Math.max(0, Math.floor(Number(sinceSeq)))
    : 0;
  const rows = await db.all(
    'SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC',
    [matchId, safeSince]
  );
  return rows.map(mapBallRow);
}

export async function getAllMatchBalls(db, matchId) {
  const rows = await db.all(
    'SELECT * FROM balls WHERE match_id = ? ORDER BY seq ASC',
    [matchId]
  );
  return rows.map(mapBallRow);
}

export async function getLastSeq(db, matchId) {
  const row = await db.get(
    'SELECT COALESCE(MAX(seq), 0) AS max_seq FROM balls WHERE match_id = ?',
    [matchId]
  );
  return row ? Number(row.max_seq) : 0;
}

export async function getLatestBallMeta(db, matchId) {
  const row = await db.get(
    'SELECT seq, timestamp FROM balls WHERE match_id = ? ORDER BY seq DESC LIMIT 1',
    [matchId]
  );
  return row ? { seq: Number(row.seq), timestamp: row.timestamp } : null;
}

export async function getInningsSummaries(db, matchId) {
  const rows = await db.all(
    'SELECT * FROM innings_summaries WHERE match_id = ? ORDER BY innings ASC',
    [matchId]
  );
  return rows.map((r) => ({
    id: r.id,
    matchId: r.match_id,
    innings: Number(r.innings),
    battingTeam: r.batting_team,
    scoreLine: r.score_line,
    headline: r.headline,
    highlights: JSON.parse(r.highlights_json),
    source: r.source,
    createdAt: r.created_at,
  }));
}

export function isUniqueConstraintError(err) {
  const msg = String(err?.message || '');
  return err?.code === '23505' || /UNIQUE constraint failed|duplicate key value/i.test(msg);
}
