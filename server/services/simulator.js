import crypto from 'node:crypto';
import { config } from '../config/index.js';
import {
  getDb,
  getAllMatchBalls,
  getLastSeq,
  getMatchRow,
} from '../db/index.js';
import {
  DEMO_MATCH_META,
  DISMISSAL_TYPES,
  SHOT_ZONES,
  computeScorecard,
  formatOvers,
} from './cricket.js';
import { scoreCompletedOver, getLeaderboard } from './predictions.js';
import {
  deterministicBallCommentary,
  deterministicInningsSummary,
  generateBallCommentary,
  generateInningsSummary,
} from './ai.js';

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function chooseDeliveryOutcome(forcedOutcome) {
  if (forcedOutcome) {
    switch (forcedOutcome) {
      case 'dot':
      case '0':
        return { runsBatter: 0, extras: 0, extraType: null, isLegal: true, isWicket: false, eventCode: '0' };
      case '1':
        return { runsBatter: 1, extras: 0, extraType: null, isLegal: true, isWicket: false, eventCode: '1' };
      case '2':
        return { runsBatter: 2, extras: 0, extraType: null, isLegal: true, isWicket: false, eventCode: '2' };
      case '3':
        return { runsBatter: 3, extras: 0, extraType: null, isLegal: true, isWicket: false, eventCode: '3' };
      case 'four':
      case '4':
        return { runsBatter: 4, extras: 0, extraType: null, isLegal: true, isWicket: false, eventCode: '4' };
      case 'six':
      case '6':
        return { runsBatter: 6, extras: 0, extraType: null, isLegal: true, isWicket: false, eventCode: '6' };
      case 'wide':
      case 'wd':
        return { runsBatter: 0, extras: 1, extraType: 'wd', isLegal: false, isWicket: false, eventCode: 'WD' };
      case 'noball':
      case 'nb':
        return { runsBatter: 1, extras: 1, extraType: 'nb', isLegal: false, isWicket: false, eventCode: 'NB+1' };
      case 'wicket':
      case 'W':
        return { runsBatter: 0, extras: 0, extraType: null, isLegal: true, isWicket: true, eventCode: 'W' };
      default:
        break;
    }
  }

  // Realistic T20 delivery probability distribution
  const r = Math.random();
  if (r < 0.25) return { runsBatter: 0, extras: 0, extraType: null, isLegal: true, isWicket: false, eventCode: '0' };
  if (r < 0.56) return { runsBatter: 1, extras: 0, extraType: null, isLegal: true, isWicket: false, eventCode: '1' };
  if (r < 0.67) return { runsBatter: 2, extras: 0, extraType: null, isLegal: true, isWicket: false, eventCode: '2' };
  if (r < 0.69) return { runsBatter: 3, extras: 0, extraType: null, isLegal: true, isWicket: false, eventCode: '3' };
  if (r < 0.82) return { runsBatter: 4, extras: 0, extraType: null, isLegal: true, isWicket: false, eventCode: '4' };
  if (r < 0.90) return { runsBatter: 6, extras: 0, extraType: null, isLegal: true, isWicket: false, eventCode: '6' };
  if (r < 0.945) return { runsBatter: 0, extras: 0, extraType: null, isLegal: true, isWicket: true, eventCode: 'W' };
  if (r < 0.975) return { runsBatter: 0, extras: 1, extraType: 'wd', isLegal: false, isWicket: false, eventCode: 'WD' };
  if (r < 0.99) return { runsBatter: 0, extras: 1, extraType: 'nb', isLegal: false, isWicket: false, eventCode: 'NB' };
  return { runsBatter: 0, extras: 1, extraType: 'lb', isLegal: true, isWicket: false, eventCode: 'LB1' };
}

function getNextCreaseState(matchRow, balls, scorecard) {
  const metadata = JSON.parse(matchRow.metadata_json || '{}');
  const activeInn = scorecard.innings[scorecard.activeInnings - 1];
  const batCode = activeInn.battingTeam.code;
  const bowlCode = activeInn.bowlingTeam.code;
  const battingSquad = (metadata.squads && metadata.squads[batCode]) || DEMO_MATCH_META.squads.IND;
  const bowlingSquad = (metadata.bowlers && metadata.bowlers[bowlCode]) || DEMO_MATCH_META.bowlers.AUS;
  const fieldingSquad = (metadata.squads && metadata.squads[bowlCode]) || DEMO_MATCH_META.squads.AUS;

  const innBalls = balls.filter((b) => b.innings === activeInn.innings);
  const outSet = new Set(
    innBalls.filter((b) => b.isWicket).map((b) => b.dismissedBatter || b.batter)
  );

  let striker = battingSquad[0];
  let nonStriker = battingSquad[1];

  if (innBalls.length > 0) {
    const prev = innBalls[innBalls.length - 1];
    striker = prev.batter;
    nonStriker = prev.nonStriker;

    // Rotate strike on odd batter runs (or odd bye/leg-bye)
    if (prev.runsBatter % 2 === 1 || ((prev.extraType === 'b' || prev.extraType === 'lb') && prev.extras % 2 === 1)) {
      [striker, nonStriker] = [nonStriker, striker];
    }

    // Replace dismissed batter
    if (prev.isWicket) {
      const nextBatter = battingSquad.find((p) => !outSet.has(p) && p !== striker && p !== nonStriker);
      if (nextBatter) {
        if (prev.dismissedBatter === nonStriker) nonStriker = nextBatter;
        else striker = nextBatter;
      }
    }

    // Swap ends at the end of a completed over
    if (prev.isLegal && activeInn.legalBalls % 6 === 0 && activeInn.legalBalls > 0) {
      [striker, nonStriker] = [nonStriker, striker];
    }
  }

  // Ensure neither is out
  if (outSet.has(striker)) {
    striker = battingSquad.find((p) => !outSet.has(p) && p !== nonStriker) || striker;
  }
  if (outSet.has(nonStriker)) {
    nonStriker = battingSquad.find((p) => !outSet.has(p) && p !== striker) || nonStriker;
  }

  const overIndex = Math.floor(activeInn.legalBalls / 6);
  const bowler = bowlingSquad[overIndex % bowlingSquad.length];

  return {
    innings: activeInn.innings,
    overNum: overIndex + 1,
    legalBallsInInnings: activeInn.legalBalls,
    striker,
    nonStriker,
    bowler,
    fielder: pick(fieldingSquad),
    activeInn,
  };
}

export class MatchSimulator {
  constructor(pubsub) {
    this.pubsub = pubsub;
    this.timer = null;
    this.paused = false;
    this.matchId = config.demoMatchId;
    this.hasViewersFn = () => true;
  }

  setHasViewersFn(fn) {
    if (typeof fn === 'function') {
      this.hasViewersFn = fn;
    }
  }

  start() {
    if (!config.simulatorEnabled) {
      console.log('[simulator] Disabled via SIMULATOR_ENABLED=false');
      return;
    }

    // Start fresh from Over 1 (0.0); the live simulator bowls every delivery from ball 1 onwards.
    const db = getDb();
    if (getLastSeq(db, this.matchId) === 0) {
      console.log('[simulator] Starting fresh live demo match from Over 1 (0.0)...');
    }

    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      if (this.paused) return;
      try {
        this.recordNextBall(this.matchId, { isAutoTick: true });
      } catch (err) {
        console.error('[simulator] Tick failed:', err.message);
      }
    }, config.simulatorIntervalMs);
    this.timer.unref?.();

    console.log(
      `[simulator] Driving match "${this.matchId}" every ${config.simulatorIntervalMs}ms (looping forever)`
    );
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  resetMatch(matchId = this.matchId, options = {}) {
    const { localOnly = false } = options;
    const db = getDb();
    const existing = getMatchRow(db, matchId);
    const metadata = JSON.parse(existing?.metadata_json || '{}');

    // Fair 50/50 random coin toss on every new match (keeps initial demo seed clean for tests)
    const teamA = { code: existing.team_a_code, name: existing.team_a_name };
    const teamB = { code: existing.team_b_code, name: existing.team_b_name };
    const tossWinner = Math.random() < 0.5 ? teamA : teamB;
    const tossDecision = Math.random() < 0.5 ? 'bat' : 'bowl';
    const battingFirst =
      tossDecision === 'bat'
        ? tossWinner
        : tossWinner.code === teamA.code
          ? teamB
          : teamA;
    const tossText = `${tossWinner.name} won the toss and elected to ${tossDecision} first`;
    metadata.battingFirstCode = battingFirst.code;

    db.prepare('DELETE FROM balls WHERE match_id = ?').run(matchId);
    db.prepare('DELETE FROM predictions WHERE match_id = ?').run(matchId);
    db.prepare('DELETE FROM innings_summaries WHERE match_id = ?').run(matchId);
    db.prepare('DELETE FROM chat_messages WHERE match_id = ?').run(matchId);
    db.prepare(
      `DELETE FROM social_circle_messages
       WHERE circle_id IN (SELECT id FROM social_circles WHERE match_id = ?)`
    ).run(matchId);
    db.prepare(
      `UPDATE matches SET status = 'live', toss_text = ?, metadata_json = ?, updated_at = ? WHERE id = ?`
    ).run(tossText, JSON.stringify(metadata), new Date().toISOString(), matchId);

    const match = getMatchRow(db, matchId);
    const scorecard = computeScorecard(match, []);
    this.pubsub?.publish(
      matchId,
      {
        type: 'reset',
        matchId,
        scorecard,
        leaderboard: [],
        tossText,
      },
      { localOnly }
    );
    return scorecard;
  }

  recordNextBall(matchId = this.matchId, options = {}) {
    const {
      forcedOutcome = null,
      skipBroadcast = false,
      skipAi = false,
      isAutoTick = false,
    } = options;
    const idleTick = isAutoTick && !this.hasViewersFn(matchId);
    const db = getDb();
    const match = getMatchRow(db, matchId);
    if (!match) {
      throw new Error(`Match "${matchId}" not found.`);
    }

    let balls = getAllMatchBalls(db, matchId);
    let scorecard = computeScorecard(match, balls);

    // Loop forever on demo match once completed
    if (scorecard.status === 'completed') {
      if (matchId === config.demoMatchId) {
        this.resetMatch(matchId, { localOnly: idleTick });
        balls = [];
        scorecard = computeScorecard(getMatchRow(db, matchId), balls);
      } else {
        throw new Error('Match is already completed.');
      }
    }

    const crease = getNextCreaseState(match, balls, scorecard);
    const outcome = chooseDeliveryOutcome(forcedOutcome);
    const nextSeq = getLastSeq(db, matchId) + 1;
    const nextLegalTotal = crease.legalBallsInInnings + (outcome.isLegal ? 1 : 0);
    const ballInOver = outcome.isLegal
      ? ((nextLegalTotal - 1) % 6) + 1
      : (crease.legalBallsInInnings % 6);
    const overLabel = outcome.isLegal
      ? formatOvers(nextLegalTotal)
      : `${Math.floor(crease.legalBallsInInnings / 6)}.${crease.legalBallsInInnings % 6}`;

    const totalRuns = outcome.runsBatter + outcome.extras;
    const dismissalType = outcome.isWicket ? pick(DISMISSAL_TYPES) : null;
    const dismissedBatter = outcome.isWicket ? crease.striker : null;
    const fielder = outcome.isWicket && ['caught', 'run out', 'stumped'].includes(dismissalType)
      ? crease.fielder
      : null;
    const shotZone = pick(SHOT_ZONES);
    const now = new Date().toISOString();

    const rawSummary = outcome.isWicket
      ? `W! ${crease.bowler} to ${crease.striker}, ${dismissalType}`
      : outcome.extraType
        ? `${outcome.eventCode} — ${crease.bowler} to ${crease.striker}, ${totalRuns} run${totalRuns === 1 ? '' : 's'}`
        : `${crease.bowler} to ${crease.striker}, ${outcome.runsBatter} run${outcome.runsBatter === 1 ? '' : 's'}`;

    // Immediate grounded commentary placeholder so feed is rich instantly & never blocked
    const initialCommentary = null;

    db.prepare(
      `INSERT INTO balls (
        match_id, seq, innings, over_num, ball_in_over, over_label, is_legal,
        batter, non_striker, bowler, runs_batter, extras, extra_type, total_runs,
        is_wicket, dismissal_type, dismissed_batter, fielder,
        event_code, raw_summary, commentary, commentary_source, shot_zone, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      matchId,
      nextSeq,
      crease.innings,
      crease.overNum,
      ballInOver,
      overLabel,
      outcome.isLegal ? 1 : 0,
      crease.striker,
      crease.nonStriker,
      crease.bowler,
      outcome.runsBatter,
      outcome.extras,
      outcome.extraType,
      totalRuns,
      outcome.isWicket ? 1 : 0,
      dismissalType,
      dismissedBatter,
      fielder,
      outcome.eventCode,
      rawSummary,
      initialCommentary,
      null,
      shotZone,
      now
    );

    const ball = {
      seq: nextSeq,
      matchId,
      innings: crease.innings,
      over: crease.overNum,
      ballInOver,
      overLabel,
      isLegal: outcome.isLegal,
      batter: crease.striker,
      nonStriker: crease.nonStriker,
      bowler: crease.bowler,
      runsBatter: outcome.runsBatter,
      extras: outcome.extras,
      extraType: outcome.extraType,
      runs: totalRuns,
      totalRuns,
      isWicket: outcome.isWicket,
      dismissalType,
      dismissedBatter,
      fielder,
      eventCode: outcome.eventCode,
      rawSummary,
      commentary: initialCommentary,
      commentarySource: null,
      shotZone,
      timestamp: now,
    };

    const updatedBalls = [...balls, ball];
    const updatedScorecard = computeScorecard(match, updatedBalls);
    const updatedInn = updatedScorecard.innings[crease.innings - 1];

    db.prepare('UPDATE matches SET status = ?, updated_at = ? WHERE id = ?').run(
      updatedScorecard.status,
      now,
      matchId
    );

    // 1. Score completed over predictions immediately when the 6th legal ball lands or innings ends
    const overCompleted =
      (outcome.isLegal && nextLegalTotal % 6 === 0) || updatedInn.completed;
    let predictionResults = [];
    if (overCompleted) {
      const overEntry = updatedInn.oversSummary.find((o) => o.over === crease.overNum);
      if (overEntry) {
        predictionResults = scoreCompletedOver(
          db,
          matchId,
          crease.innings,
          crease.overNum,
          overEntry.runs
        );
      }
    }

    // 2. Immediately fan out the ball over WebSocket / Redis Pub/Sub (NEVER waits for AI!)
    // When no viewer is connected on an auto-tick, publish locally only to preserve Redis quota.
    if (!skipBroadcast && this.pubsub) {
      const pubOpts = { localOnly: idleTick };
      this.pubsub.publish(
        matchId,
        {
          type: 'ball',
          seq: ball.seq,
          matchId,
          ball,
          scorecard: updatedScorecard,
        },
        pubOpts
      );

      if (predictionResults.length > 0) {
        this.pubsub.publish(
          matchId,
          {
            type: 'prediction_result',
            matchId,
            innings: crease.innings,
            over: crease.overNum,
            results: predictionResults,
          },
          pubOpts
        );
        this.pubsub.publish(
          matchId,
          {
            type: 'leaderboard',
            matchId,
            leaderboard: getLeaderboard(db, matchId),
          },
          pubOpts
        );
      }
    }

    // 3. Fire-and-forget AI commentary (M6a: never blocks live feed).
    // When idle (0 viewers on auto-tick), persist grounded commentary directly without calling Gemini.
    if (!skipAi) {
      if (idleTick) {
        const text = deterministicBallCommentary(ball);
        db.prepare('UPDATE balls SET commentary = ?, commentary_source = ? WHERE match_id = ? AND seq = ?').run(
          text,
          'grounded-engine',
          matchId,
          ball.seq
        );
      } else {
        this.enrichCommentaryAsync(matchId, ball);
      }
    }

    // 4. G2: Fire-and-forget AI innings summary when an innings ends
    if (updatedInn.completed && !skipAi) {
      const existingSummary = db
        .prepare('SELECT id FROM innings_summaries WHERE match_id = ? AND innings = ?')
        .get(matchId, crease.innings);
      if (!existingSummary) {
        if (idleTick) {
          this.saveDeterministicSummary(matchId, updatedInn);
        } else {
          this.generateInningsSummaryAsync(matchId, updatedInn);
        }
      }
    }

    return { ball, scorecard: updatedScorecard, predictionResults };
  }

  async enrichCommentaryAsync(matchId, ball) {
    try {
      const result = await generateBallCommentary(ball);
      const db = getDb();
      db.prepare('UPDATE balls SET commentary = ?, commentary_source = ? WHERE match_id = ? AND seq = ?').run(
        result.text,
        result.source,
        matchId,
        ball.seq
      );
      this.pubsub?.publish(matchId, {
        type: 'commentary',
        matchId,
        seq: ball.seq,
        commentary: result.text,
        source: result.source,
      });
    } catch (err) {
      console.warn('[ai-commentary] Failed for seq', ball.seq, err.message);
    }
  }

  saveDeterministicSummary(matchId, inn) {
    try {
      const summary = deterministicInningsSummary(inn);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const db = getDb();
      db.prepare(
        `INSERT OR IGNORE INTO innings_summaries
         (id, match_id, innings, batting_team, score_line, headline, highlights_json, source, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        matchId,
        inn.innings,
        inn.battingTeam.name,
        inn.scoreLine,
        summary.headline,
        JSON.stringify(summary.highlights),
        summary.source,
        now
      );
    } catch (err) {
      console.warn('[ai-summary] Idle save failed for innings', inn.innings, err.message);
    }
  }

  async generateInningsSummaryAsync(matchId, inn) {
    try {
      const summary = await generateInningsSummary(inn);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const db = getDb();
      db.prepare(
        `INSERT OR IGNORE INTO innings_summaries
         (id, match_id, innings, batting_team, score_line, headline, highlights_json, source, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        matchId,
        inn.innings,
        inn.battingTeam.name,
        inn.scoreLine,
        summary.headline,
        JSON.stringify(summary.highlights),
        summary.source,
        now
      );

      this.pubsub?.publish(matchId, {
        type: 'innings_summary',
        matchId,
        summary: {
          id,
          matchId,
          innings: inn.innings,
          battingTeam: inn.battingTeam.name,
          scoreLine: inn.scoreLine,
          headline: summary.headline,
          highlights: summary.highlights,
          source: summary.source,
          createdAt: now,
        },
      });
    } catch (err) {
      console.warn('[ai-summary] Failed for innings', inn.innings, err.message);
    }
  }
}
