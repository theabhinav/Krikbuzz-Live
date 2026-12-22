import crypto from 'node:crypto';
import { config } from './config.js';
import {
  getDb,
  getAllMatchBalls,
  getLastSeq,
  getLatestBallMeta,
  getMatchRow,
  isUniqueConstraintError,
} from './db.js';
import {
  DEMO_MATCH_META,
  DISMISSAL_TYPES,
  SHOT_ZONES,
  computeScorecard,
  formatOvers,
} from './cricket.js';
import { scoreCompletedOver, getLeaderboard } from './predictions.js';
import { generateBallCommentary, generateInningsSummary } from './ai.js';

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
    if (
      prev.runsBatter % 2 === 1 ||
      ((prev.extraType === 'b' || prev.extraType === 'lb') && prev.extras % 2 === 1)
    ) {
      [striker, nonStriker] = [nonStriker, striker];
    }

    // Replace dismissed batter
    if (prev.isWicket) {
      const nextBatter = battingSquad.find(
        (p) => !outSet.has(p) && p !== striker && p !== nonStriker
      );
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
    this.tickInFlight = false;
    this.bootstrapped = false;
    this.lastSeenSeq = 0;
  }

  async ensureBootstrapped() {
    if (this.bootstrapped) return;
    const db = await getDb();
    const lastSeq = await getLastSeq(db, this.matchId);
    if (lastSeq === 0) {
      console.log('[simulator] Bootstrapping initial balls for live demo match...');
      for (let i = 0; i < 14; i++) {
        await this.recordNextBall(this.matchId, { skipBroadcast: true, skipAi: true });
      }
    }
    this.bootstrapped = true;
  }

  async start({ demandDriven = config.isVercel } = {}) {
    if (!config.simulatorEnabled) {
      console.log('[simulator] Disabled via SIMULATOR_ENABLED=false');
      return;
    }

    await this.ensureBootstrapped();

    if (demandDriven) {
      console.log(
        `[simulator] Demand-driven mode ready for "${this.matchId}" (${config.simulatorIntervalMs}ms while viewers connected; zero idle quota burn)`
      );
      return;
    }

    this.startLoop();
  }

  startLoop() {
    if (!config.simulatorEnabled || this.timer) return;
    this.timer = setInterval(() => {
      if (this.paused) return;
      void this.runSafeTick();
    }, config.simulatorIntervalMs);
    this.timer.unref?.();

    console.log(
      `[simulator] Driving match "${this.matchId}" every ${config.simulatorIntervalMs}ms (looping forever)`
    );
  }

  /**
   * Called by wsHub when active connections transition 0 -> 1 or 1 -> 0.
   * Ensures zero idle CPU/DB/Redis/Gemini burn on serverless platforms (stays well inside free tier).
   */
  handleViewerActivity(activeConnections) {
    if (!config.simulatorEnabled || !config.isVercel) return;
    if (activeConnections > 0) {
      if (!this.timer) {
        this.startLoop();
        void this.catchUpIfStale(this.matchId);
      }
    } else if (this.timer) {
      this.stop();
      console.log('[simulator] All viewers disconnected — paused ticker to save quota.');
    }
  }

  async runSafeTick() {
    if (this.tickInFlight || this.paused) return;
    this.tickInFlight = true;
    try {
      // Distributed lease so only one serverless instance writes each tick
      const leaseTtl = Math.max(1500, config.simulatorIntervalMs - 250);
      const isLeader = this.pubsub?.tryAcquireSimLease
        ? await this.pubsub.tryAcquireSimLease(this.matchId, leaseTtl)
        : true;

      if (isLeader) {
        await this.recordNextBall(this.matchId);
      } else if (this.pubsub?.mode !== 'redis') {
        // Without TCP Redis Pub/Sub, sync any ball written by the leader instance from DB
        await this.syncLatestFromDb(this.matchId);
      }
    } catch (err) {
      console.error('[simulator] Tick failed:', err.message);
    } finally {
      this.tickInFlight = false;
    }
  }

  async syncLatestFromDb(matchId = this.matchId) {
    const db = await getDb();
    const meta = await getLatestBallMeta(db, matchId);
    if (!meta || meta.seq <= this.lastSeenSeq) return;
    const match = await getMatchRow(db, matchId);
    if (!match) return;
    const allBalls = await getAllMatchBalls(db, matchId);
    const scorecard = computeScorecard(match, allBalls);
    const newBalls = allBalls.filter((b) => b.seq > this.lastSeenSeq);
    this.lastSeenSeq = meta.seq;
    for (const ball of newBalls) {
      await this.pubsub?.publish(matchId, {
        type: 'ball',
        seq: ball.seq,
        matchId,
        ball,
        scorecard,
      });
    }
  }

  /**
   * For serverless REST/WS cold wakeups: if demo match hasn't ticked recently, generate next ball right away
   * so evaluators and fans ALWAYS see a live advancing match.
   */
  async catchUpIfStale(matchId = this.matchId) {
    if (!config.simulatorEnabled || this.paused || matchId !== config.demoMatchId) return;
    if (this.tickInFlight) return;
    try {
      await this.ensureBootstrapped();
      const db = await getDb();
      const meta = await getLatestBallMeta(db, matchId);
      const ageMs = meta?.timestamp ? Date.now() - Date.parse(meta.timestamp) : Infinity;
      if (ageMs >= Math.max(2200, config.simulatorIntervalMs)) {
        await this.runSafeTick();
      }
    } catch (err) {
      console.warn('[simulator] catchUpIfStale failed:', err.message);
    }
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async resetMatch(matchId = this.matchId) {
    const db = await getDb();
    await db.run('DELETE FROM balls WHERE match_id = ?', [matchId]);
    await db.run('DELETE FROM predictions WHERE match_id = ?', [matchId]);
    await db.run('DELETE FROM innings_summaries WHERE match_id = ?', [matchId]);
    await db.run(`UPDATE matches SET status = 'live', updated_at = ? WHERE id = ?`, [
      new Date().toISOString(),
      matchId,
    ]);
    this.lastSeenSeq = 0;
    const match = await getMatchRow(db, matchId);
    const scorecard = computeScorecard(match, []);
    await this.pubsub?.publish(matchId, {
      type: 'reset',
      matchId,
      scorecard,
      leaderboard: [],
    });
    return scorecard;
  }

  async recordNextBall(matchId = this.matchId, options = {}) {
    const { forcedOutcome = null, skipBroadcast = false, skipAi = false } = options;
    const db = await getDb();

    for (let attempt = 0; attempt < 3; attempt++) {
      const match = await getMatchRow(db, matchId);
      if (!match) {
        throw new Error(`Match "${matchId}" not found.`);
      }

      let balls = await getAllMatchBalls(db, matchId);
      let scorecard = computeScorecard(match, balls);

      // Loop forever on demo match once completed
      if (scorecard.status === 'completed') {
        if (matchId === config.demoMatchId) {
          await this.resetMatch(matchId);
          balls = [];
          scorecard = computeScorecard(await getMatchRow(db, matchId), balls);
        } else {
          throw new Error('Match is already completed.');
        }
      }

      const crease = getNextCreaseState(match, balls, scorecard);
      const outcome = chooseDeliveryOutcome(forcedOutcome);
      const nextSeq = (await getLastSeq(db, matchId)) + 1;
      const nextLegalTotal = crease.legalBallsInInnings + (outcome.isLegal ? 1 : 0);
      const ballInOver = outcome.isLegal
        ? ((nextLegalTotal - 1) % 6) + 1
        : crease.legalBallsInInnings % 6;
      const overLabel = outcome.isLegal
        ? formatOvers(nextLegalTotal)
        : `${Math.floor(crease.legalBallsInInnings / 6)}.${crease.legalBallsInInnings % 6}`;

      const totalRuns = outcome.runsBatter + outcome.extras;
      const dismissalType = outcome.isWicket ? pick(DISMISSAL_TYPES) : null;
      const dismissedBatter = outcome.isWicket ? crease.striker : null;
      const fielder =
        outcome.isWicket && ['caught', 'run out', 'stumped'].includes(dismissalType)
          ? crease.fielder
          : null;
      const shotZone = pick(SHOT_ZONES);
      const now = new Date().toISOString();

      const rawSummary = outcome.isWicket
        ? `W! ${crease.bowler} to ${crease.striker}, ${dismissalType}`
        : outcome.extraType
          ? `${outcome.eventCode} — ${crease.bowler} to ${crease.striker}, ${totalRuns} run${totalRuns === 1 ? '' : 's'}`
          : `${crease.bowler} to ${crease.striker}, ${outcome.runsBatter} run${outcome.runsBatter === 1 ? '' : 's'}`;

      const initialCommentary = null;

      try {
        await db.run(
          `INSERT INTO balls (
            match_id, seq, innings, over_num, ball_in_over, over_label, is_legal,
            batter, non_striker, bowler, runs_batter, extras, extra_type, total_runs,
            is_wicket, dismissal_type, dismissed_batter, fielder,
            event_code, raw_summary, commentary, commentary_source, shot_zone, timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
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
            now,
          ]
        );
      } catch (err) {
        // Safe retry if another serverless instance inserted the same seq simultaneously
        if (isUniqueConstraintError(err) && attempt < 2) {
          continue;
        }
        throw err;
      }

      this.lastSeenSeq = nextSeq;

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

      await db.run('UPDATE matches SET status = ?, updated_at = ? WHERE id = ?', [
        updatedScorecard.status,
        now,
        matchId,
      ]);

      // 1. Score completed over predictions immediately when the 6th legal ball lands or innings ends
      const overCompleted =
        (outcome.isLegal && nextLegalTotal % 6 === 0) || updatedInn.completed;
      let predictionResults = [];
      if (overCompleted) {
        const overEntry = updatedInn.oversSummary.find((o) => o.over === crease.overNum);
        if (overEntry) {
          predictionResults = await scoreCompletedOver(
            db,
            matchId,
            crease.innings,
            crease.overNum,
            overEntry.runs
          );
        }
      }

      // 2. Immediately fan out the ball over WebSocket / Redis Pub/Sub (NEVER waits for AI!)
      if (!skipBroadcast && this.pubsub) {
        await this.pubsub.publish(matchId, {
          type: 'ball',
          seq: ball.seq,
          matchId,
          ball,
          scorecard: updatedScorecard,
        });

        if (predictionResults.length > 0) {
          await this.pubsub.publish(matchId, {
            type: 'prediction_result',
            matchId,
            innings: crease.innings,
            over: crease.overNum,
            results: predictionResults,
          });
          await this.pubsub.publish(matchId, {
            type: 'leaderboard',
            matchId,
            leaderboard: await getLeaderboard(db, matchId),
          });
        }
      }

      // 3. Fire-and-forget AI commentary (M6a: never blocks live feed)
      if (!skipAi) {
        void this.enrichCommentaryAsync(matchId, ball);
      }

      // 4. G2: Fire-and-forget AI innings summary when an innings ends
      if (updatedInn.completed && !skipAi) {
        const existingSummary = await db.get(
          'SELECT id FROM innings_summaries WHERE match_id = ? AND innings = ?',
          [matchId, crease.innings]
        );
        if (!existingSummary) {
          void this.generateInningsSummaryAsync(matchId, updatedInn);
        }
      }

      return { ball, scorecard: updatedScorecard, predictionResults };
    }

    throw new Error('Failed to record ball due to concurrent sequence contention.');
  }

  async enrichCommentaryAsync(matchId, ball) {
    try {
      const result = await generateBallCommentary(ball);
      const db = await getDb();
      await db.run(
        'UPDATE balls SET commentary = ?, commentary_source = ? WHERE match_id = ? AND seq = ?',
        [result.text, result.source, matchId, ball.seq]
      );
      await this.pubsub?.publish(matchId, {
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

  async generateInningsSummaryAsync(matchId, inn) {
    try {
      const summary = await generateInningsSummary(inn);
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const db = await getDb();
      await db.run(
        `INSERT INTO innings_summaries
         (id, match_id, innings, batting_team, score_line, headline, highlights_json, source, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (match_id, innings) DO NOTHING`,
        [
          id,
          matchId,
          inn.innings,
          inn.battingTeam.name,
          inn.scoreLine,
          summary.headline,
          JSON.stringify(summary.highlights),
          summary.source,
          now,
        ]
      );

      await this.pubsub?.publish(matchId, {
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
