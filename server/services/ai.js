import { GoogleGenAI } from '@google/genai';
import { config } from '../config/index.js';
import { getRunBucket } from './cricket.js';

let geminiClient = null;
function getGemini() {
  if (!config.geminiApiKey) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({ apiKey: config.geminiApiKey });
  }
  return geminiClient;
}

export function getAiStatus() {
  return {
    provider: config.geminiApiKey ? 'google-ai-studio' : 'grounded-fallback',
    model: config.geminiApiKey ? config.geminiModel : 'deterministic-grounded-v1',
    geminiConfigured: Boolean(config.geminiApiKey),
    features: {
      commentary: true,
      askTheMatch: true,
      moderation: true,
      inningsSummary: true,
    },
  };
}

// =========================================================================
// M6(a): One-line AI commentary generated from ball data ONLY
// =========================================================================
export function deterministicBallCommentary(ball) {
  const zone = ball.shotZone || 'down the ground';
  if (ball.isWicket) {
    const out = ball.dismissedBatter || ball.batter;
    const how =
      ball.dismissalType === 'bowled'
        ? `clean bowled by ${ball.bowler}`
        : ball.dismissalType === 'lbw'
          ? `trapped LBW by ${ball.bowler}`
          : ball.dismissalType === 'run out'
            ? `run out by ${ball.fielder || 'a sharp throw'}`
            : ball.dismissalType === 'stumped'
              ? `stumped by ${ball.fielder || 'the keeper'} off ${ball.bowler}`
              : ball.dismissalType === 'caught & bowled'
                ? `caught and bowled by ${ball.bowler}`
                : `caught by ${ball.fielder || 'the fielder'} off ${ball.bowler}`;
    return `WICKET! ${out} departs (${how}). Huge breakthrough for the bowling side at ${ball.overLabel}.`;
  }
  if (ball.extraType === 'wd') {
    return `Wide ball from ${ball.bowler}; ${ball.totalRuns} extra run${ball.totalRuns === 1 ? '' : 's'} added to the total at ${ball.overLabel}.`;
  }
  if (ball.extraType === 'nb') {
    return `No-ball called against ${ball.bowler}! ${ball.runsBatter > 0 ? `${ball.batter} takes ${ball.runsBatter} off the bat, ` : ''}${ball.totalRuns} total run${ball.totalRuns === 1 ? '' : 's'} added.`;
  }
  if (ball.extraType === 'b' || ball.extraType === 'lb') {
    const label = ball.extraType === 'b' ? 'Bye' : 'Leg-bye';
    return `${label}: ${ball.bowler} to ${ball.batter}, ${ball.extras} extra run${ball.extras === 1 ? '' : 's'} stolen at ${ball.overLabel}.`;
  }
  if (ball.runsBatter === 6) {
    return `SIX! ${ball.batter} launches ${ball.bowler} ${zone} for a maximum!`;
  }
  if (ball.runsBatter === 4) {
    return `FOUR! ${ball.batter} dispatches ${ball.bowler} ${zone} to the boundary rope.`;
  }
  if (ball.runsBatter === 0) {
    return `Dot ball — ${ball.bowler} keeps it tight, ${ball.batter} can't beat the field at ${ball.overLabel}.`;
  }
  if (ball.runsBatter === 1) {
    return `Single taken — ${ball.batter} nudges ${ball.bowler} ${zone} and rotates strike.`;
  }
  if (ball.runsBatter === 2) {
    return `Two runs! ${ball.batter} places ${ball.bowler} ${zone} and sprints back for the second.`;
  }
  return `${ball.runsBatter} runs off ${ball.bowler} by ${ball.batter}, worked ${zone} at ${ball.overLabel}.`;
}

export async function generateBallCommentary(ball) {
  const ai = getGemini();
  if (!ai) {
    return { text: deterministicBallCommentary(ball), source: 'grounded-engine' };
  }

  const factPacket = {
    overLabel: ball.overLabel,
    batter: ball.batter,
    bowler: ball.bowler,
    runsBatter: ball.runsBatter,
    extras: ball.extras,
    extraType: ball.extraType,
    totalRuns: ball.totalRuns,
    isWicket: ball.isWicket,
    dismissalType: ball.dismissalType,
    dismissedBatter: ball.dismissedBatter,
    fielder: ball.fielder,
    shotZone: ball.shotZone,
  };

  try {
    const response = await ai.models.generateContent({
      model: config.geminiModel,
      contents: `Write exactly ONE energetic cricket commentary sentence (max 22 words) describing ONLY this delivery. Do NOT mention match totals, scores, strike rates, overs remaining, or anything not in the JSON.

Delivery JSON: ${JSON.stringify(factPacket)}`,
      config: {
        temperature: 0.35,
        maxOutputTokens: 60,
      },
    });

    const line = (response.text || '').replace(/\s+/g, ' ').trim();
    if (!line || line.length < 8) {
      return { text: deterministicBallCommentary(ball), source: 'grounded-engine' };
    }

    // Sanity check: don't claim a six on a non-6 or wicket on a non-wicket
    if (!ball.isWicket && /\b(wicket|out|bowled|dismissed|departs)\b/i.test(line)) {
      return { text: deterministicBallCommentary(ball), source: 'grounded-engine' };
    }
    if (ball.runsBatter < 6 && /\bsix\b|\bmaximum\b/i.test(line)) {
      return { text: deterministicBallCommentary(ball), source: 'grounded-engine' };
    }

    return { text: line.slice(0, 220), source: 'gemini' };
  } catch {
    return { text: deterministicBallCommentary(ball), source: 'grounded-engine' };
  }
}

// =========================================================================
// M6(b): Grounded "Ask the match" Q&A with strict numeric guardrail
// =========================================================================
export function buildMatchFacts(scorecard, balls) {
  const allBatters = [];
  const allBowlers = [];
  for (const inn of scorecard.innings) {
    for (const b of inn.batters) {
      allBatters.push({ ...b, innings: inn.innings, team: inn.battingTeam.code });
    }
    for (const bw of inn.bowlers) {
      allBowlers.push({ ...bw, innings: inn.innings, team: inn.bowlingTeam.code });
    }
  }

  const topScorer = [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] || null;
  const topSixHitter = [...allBatters].sort((a, b) => b.sixes - a.sixes || b.runs - a.runs)[0] || null;
  const topFourHitter = [...allBatters].sort((a, b) => b.fours - a.fours || b.runs - a.runs)[0] || null;
  const bestBowler =
    [...allBowlers].sort(
      (a, b) => b.wickets - a.wickets || a.economy - b.economy || a.runs - b.runs
    )[0] || null;

  const totalSixes = balls.filter((b) => b.runsBatter === 6).length;
  const totalFours = balls.filter((b) => b.runsBatter === 4).length;
  const totalWickets = balls.filter((b) => b.isWicket).length;
  const totalExtras = balls.reduce((sum, b) => sum + b.extras, 0);
  const lastSixBalls = balls.slice(-6).map((b) => ({
    seq: b.seq,
    overLabel: b.overLabel,
    batter: b.batter,
    bowler: b.bowler,
    eventCode: b.eventCode,
    totalRuns: b.totalRuns,
    isWicket: b.isWicket,
  }));

  const activeInn = scorecard.innings[scorecard.activeInnings - 1];
  const powerplayBalls = activeInn ? balls.filter((b) => b.innings === activeInn.innings && b.over <= 6) : [];
  const powerplayRuns = powerplayBalls.reduce((s, b) => s + b.totalRuns, 0);
  const powerplayWickets = powerplayBalls.filter((b) => b.isWicket).length;

  return {
    matchId: scorecard.matchId,
    title: scorecard.title,
    venue: scorecard.venue,
    tossText: scorecard.tossText,
    status: scorecard.status,
    statusText: scorecard.statusText,
    activeInnings: scorecard.activeInnings,
    scoreLine: scorecard.scoreLine,
    runs: scorecard.runs,
    wickets: scorecard.wickets,
    overs: scorecard.overs,
    runRate: scorecard.runRate,
    target: scorecard.target,
    runsNeeded: scorecard.runsNeeded,
    ballsRemaining: scorecard.ballsRemaining,
    requiredRunRate: scorecard.requiredRunRate,
    totalBallsRecorded: balls.length,
    totalSixes,
    totalFours,
    totalWickets,
    totalExtras,
    powerplay: {
      innings: activeInn?.innings ?? 1,
      runs: powerplayRuns,
      wickets: powerplayWickets,
    },
    topScorer,
    topSixHitter,
    topFourHitter,
    bestBowler,
    activeBatters: scorecard.activeBatters,
    currentBowler: scorecard.currentBowler,
    inningsSummary: scorecard.innings.map((inn) => ({
      innings: inn.innings,
      team: inn.battingTeam.code,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      runRate: inn.runRate,
      extras: inn.extras,
      fallOfWickets: inn.fallOfWickets,
      batters: inn.batters.map((b) => ({
        name: b.name,
        runs: b.runs,
        balls: b.balls,
        fours: b.fours,
        sixes: b.sixes,
        strikeRate: b.strikeRate,
        dismissal: b.dismissal,
      })),
      bowlers: inn.bowlers.map((bw) => ({
        name: bw.name,
        overs: bw.overs,
        runs: bw.runs,
        wickets: bw.wickets,
        economy: bw.economy,
      })),
      oversSummary: inn.oversSummary.map((o) => ({
        over: o.over,
        runs: o.runs,
        wickets: o.wickets,
        bucket: o.bucket,
      })),
    })),
    lastSixBalls,
  };
}

const OUT_OF_SCOPE_PATTERNS = [
  /\b(weather|rain|forecast|temperature|humidity|wind speed)\b/i,
  /\b(salary|net worth|age|wife|girlfriend|married|born|birthday|height|instagram|followers)\b/i,
  /\b(world cup|next match|next year|history|career|all[- ]time|last year|2023|2024|2025|ipl trophy)\b/i,
  /\b(who will win|predict the winner|guarantee|bet|odds|stock|crypto|president|prime minister|movie)\b/i,
  /\b(umpire|referee|ticket price|attendance|crowd count|speed gun|km\/h|mph|swing angle|spin rate|drs hawk)\b/i,
  /\b(recipe|code|python|javascript|math problem|translate|poem|joke)\b/i,
];

function isClearlyOutOfScope(question) {
  return OUT_OF_SCOPE_PATTERNS.some((re) => re.test(question));
}

function collectAllowedNumbers(obj, set = new Set()) {
  if (typeof obj === 'number' && Number.isFinite(obj)) {
    set.add(Number(obj.toFixed(2)));
    set.add(Number(obj.toFixed(1)));
    set.add(Math.trunc(obj));
    set.add(Math.round(obj));
    return set;
  }
  if (typeof obj === 'string') {
    const nums = obj.match(/\d+(?:\.\d+)?/g) || [];
    for (const n of nums) {
      const val = Number(n);
      if (Number.isFinite(val)) {
        set.add(Number(val.toFixed(2)));
        set.add(Number(val.toFixed(1)));
        set.add(Math.trunc(val));
      }
    }
    return set;
  }
  if (Array.isArray(obj)) {
    for (const item of obj) collectAllowedNumbers(item, set);
    return set;
  }
  if (obj && typeof obj === 'object') {
    for (const val of Object.values(obj)) collectAllowedNumbers(val, set);
  }
  return set;
}

function verifyNumericGrounding(answer, facts) {
  const allowed = collectAllowedNumbers(facts);
  // Also allow standard cricket structural numbers (1, 2, 3, 4, 6, 10, 20, 100)
  for (const base of [0, 1, 2, 3, 4, 6, 10, 20]) allowed.add(base);

  const tokens = answer.match(/\b\d+(?:\.\d+)?\b/g) || [];
  for (const token of tokens) {
    const num = Number(token);
    if (!Number.isFinite(num)) continue;
    const ok =
      allowed.has(num) ||
      allowed.has(Number(num.toFixed(1))) ||
      allowed.has(Math.trunc(num));
    if (!ok) return false;
  }
  return true;
}

export function deterministicAnswerQuestion(question, facts) {
  const q = String(question || '').trim().toLowerCase();
  if (!q) {
    return {
      answer: 'Please ask a question about the current match data, such as the top scorer, best bowler, or run rate.',
      refused: true,
      sources: [],
      mode: 'grounded-engine',
    };
  }

  if (isClearlyOutOfScope(q)) {
    return {
      answer:
        "I can't answer that from the stored match data. I only have ball-by-ball records for this match (scores, batters, bowlers, overs, extras, and wickets).",
      refused: true,
      sources: ['match-scope-guardrail'],
      mode: 'grounded-engine',
    };
  }

  if (facts.totalBallsRecorded === 0) {
    return {
      answer: 'No balls have been recorded for this match yet, so there are no live stats to report.',
      refused: true,
      sources: ['balls:0'],
      mode: 'grounded-engine',
    };
  }

  if (/\b(top\s*scorer|highest\s*scorer|most\s*runs|leading\s*scorer|best\s*bat(?:ter|sman)?)\b/i.test(q)) {
    const ts = facts.topScorer;
    if (!ts) {
      return { answer: 'No batting figures are recorded yet.', refused: true, sources: [], mode: 'grounded-engine' };
    }
    const fourLabel = ts.fours === 1 ? 'four' : 'fours';
    const sixLabel = ts.sixes === 1 ? 'six' : 'sixes';
    return {
      answer: `Top scorer: ${ts.name} (${ts.team}, Innings ${ts.innings}) with ${ts.runs} runs off ${ts.balls} balls (${ts.fours} ${fourLabel}, ${ts.sixes} ${sixLabel}, SR ${ts.strikeRate}).`,
      refused: false,
      sources: [`innings:${ts.innings}:batters`, `scorecard:${facts.matchId}`],
      mode: 'grounded-engine',
    };
  }

  if (/\b(best\s*bowler|most\s*wickets|top\s*wicket|leading\s*wicket|purple\s*cap)\b/i.test(q)) {
    const bb = facts.bestBowler;
    if (!bb) {
      return { answer: 'No bowling figures are recorded yet.', refused: true, sources: [], mode: 'grounded-engine' };
    }
    return {
      answer: `Best bowler: ${bb.name} (${bb.team}, Innings ${bb.innings}) with ${bb.wickets} wicket${bb.wickets === 1 ? '' : 's'} for ${bb.runs} runs in ${bb.overs} overs (Econ ${bb.economy}).`,
      refused: false,
      sources: [`innings:${bb.innings}:bowlers`],
      mode: 'grounded-engine',
    };
  }

  if (/\b(most\s*six|sixes|maximums)\b/i.test(q)) {
    const sh = facts.topSixHitter;
    return {
      answer: `Total sixes in the match: ${facts.totalSixes}. Leading six-hitter: ${sh?.name ?? 'N/A'} with ${sh?.sixes ?? 0} sixes (${sh?.runs ?? 0} runs).`,
      refused: false,
      sources: ['balls:sixes'],
      mode: 'grounded-engine',
    };
  }

  if (/\b(most\s*four|fours|boundaries)\b/i.test(q)) {
    const fh = facts.topFourHitter;
    return {
      answer: `Boundaries so far: ${facts.totalFours} fours and ${facts.totalSixes} sixes. Most fours: ${fh?.name ?? 'N/A'} with ${fh?.fours ?? 0} fours.`,
      refused: false,
      sources: ['balls:boundaries'],
      mode: 'grounded-engine',
    };
  }

  if (/\b(required|rrr|need|target|chase)\b/i.test(q)) {
    if (facts.target === null) {
      return {
        answer: `No target is set yet — we are in Innings 1 (${facts.scoreLine}, run rate ${facts.runRate}).`,
        refused: false,
        sources: ['scorecard:innings1'],
        mode: 'grounded-engine',
      };
    }
    return {
      answer: `Target is ${facts.target}. Status: ${facts.statusText}. Required run rate: ${facts.requiredRunRate ?? 'N/A'} (${facts.runsNeeded} needed off ${facts.ballsRemaining} balls).`,
      refused: false,
      sources: ['scorecard:target'],
      mode: 'grounded-engine',
    };
  }

  if (/\b(run\s*rate|crr|scoring\s*rate)\b/i.test(q)) {
    return {
      answer: `Current run rate is ${facts.runRate} (${facts.scoreLine}).${facts.requiredRunRate !== null ? ` Required run rate is ${facts.requiredRunRate}.` : ''}`,
      refused: false,
      sources: ['scorecard:runRate'],
      mode: 'grounded-engine',
    };
  }

  if (/\b(extra|wide|no[- ]?ball|bye|leg[- ]?bye)\b/i.test(q)) {
    const inn = facts.inningsSummary[facts.activeInnings - 1];
    return {
      answer: `Total extras across the match: ${facts.totalExtras}. In Innings ${facts.activeInnings}: ${inn.extras.total} extras (WD ${inn.extras.wd}, NB ${inn.extras.nb}, B ${inn.extras.b}, LB ${inn.extras.lb}).`,
      refused: false,
      sources: [`innings:${facts.activeInnings}:extras`],
      mode: 'grounded-engine',
    };
  }

  if (/\b(powerplay|first\s*6|first\s*six)\b/i.test(q)) {
    return {
      answer: `Innings ${facts.powerplay.innings} powerplay (overs 1-6): ${facts.powerplay.runs}/${facts.powerplay.wickets}.`,
      refused: false,
      sources: [`innings:${facts.powerplay.innings}:powerplay`],
      mode: 'grounded-engine',
    };
  }

  if (/\b(last\s*ball|last\s*over|recent|previous\s*ball)\b/i.test(q)) {
    const seqText = facts.lastSixBalls
      .map((b) => `${b.overLabel}: ${b.eventCode}`)
      .join(', ');
    return {
      answer: `Last ${facts.lastSixBalls.length} deliveries: ${seqText}. Current score: ${facts.scoreLine}.`,
      refused: false,
      sources: ['balls:recent'],
      mode: 'grounded-engine',
    };
  }

  if (/\b(wicket|dismiss|fall\s*of\s*wicket|fow|out)\b/i.test(q)) {
    const inn = facts.inningsSummary[facts.activeInnings - 1];
    const fow = inn.fallOfWickets.map((f) => `${f.wicket}-${f.runs} (${f.batter}, ${f.over})`).join(', ');
    return {
      answer: `Total wickets in match: ${facts.totalWickets}. Innings ${facts.activeInnings} fall of wickets: ${fow || 'none yet'}.`,
      refused: false,
      sources: [`innings:${facts.activeInnings}:fow`],
      mode: 'grounded-engine',
    };
  }

  if (/\b(score|status|summary|what\s+is\s+happening|who\s+is\s+batting|crease|batter|bowler)\b/i.test(q)) {
    const battersText = facts.activeBatters
      .map((b) => `${b.name}${b.onStrike ? '*' : ''} ${b.runs} (${b.balls})`)
      .join(', ');
    const bowler = facts.currentBowler;
    return {
      answer: `${facts.scoreLine}, CRR ${facts.runRate}. ${facts.statusText}. Crease: ${battersText || 'N/A'}. Bowler: ${bowler?.name ?? 'N/A'} ${bowler?.overs ?? '0.0'}-${bowler?.runs ?? 0}-${bowler?.wickets ?? 0}.`,
      refused: false,
      sources: [`scorecard:${facts.matchId}`],
      mode: 'grounded-engine',
    };
  }

  if (/\b(toss|venue|where|stadium)\b/i.test(q)) {
    return {
      answer: `${facts.title} at ${facts.venue}. ${facts.tossText}.`,
      refused: false,
      sources: ['match:metadata'],
      mode: 'grounded-engine',
    };
  }

  // Check if user asks about a specific player in our data
  const allPlayers = [
    ...facts.inningsSummary.flatMap((i) => i.batters.map((b) => ({ kind: 'bat', ...b, innings: i.innings }))),
    ...facts.inningsSummary.flatMap((i) => i.bowlers.map((bw) => ({ kind: 'bowl', ...bw, innings: i.innings }))),
  ];
  const matchedPlayer = allPlayers.find((p) => {
    const lastName = p.name.split(' ').pop()?.toLowerCase();
    return lastName && lastName.length > 2 && q.includes(lastName);
  });
  if (matchedPlayer) {
    const lines = allPlayers
      .filter((p) => p.name === matchedPlayer.name)
      .map((p) =>
        p.kind === 'bat'
          ? `Batting (Inn ${p.innings}): ${p.runs} (${p.balls}), ${p.fours}x4, ${p.sixes}x6, SR ${p.strikeRate}, ${p.dismissal}`
          : `Bowling (Inn ${p.innings}): ${p.overs} ov, ${p.runs} runs, ${p.wickets} wkts, Econ ${p.economy}`
      );
    return {
      answer: `${matchedPlayer.name} — ${lines.join(' | ')}.`,
      refused: false,
      sources: [`player:${matchedPlayer.name}`],
      mode: 'grounded-engine',
    };
  }

  // Strict refusal when we don't have a reliable grounded answer
  return {
    answer:
      "I can't verify that from the stored match data. Try asking about the score, run rate, top scorer, best bowler, boundaries, extras, fall of wickets, powerplay, last 6 balls, or a specific player in this match.",
    refused: true,
    sources: ['grounding-guardrail'],
    mode: 'grounded-engine',
  };
}

export async function answerMatchQuestion(question, scorecard, balls) {
  const facts = buildMatchFacts(scorecard, balls);
  const cleanQ = String(question || '').trim();

  if (!cleanQ) {
    return {
      answer: 'Please enter a question about the match.',
      grounded: true,
      refused: true,
      sources: [],
      mode: 'grounded-engine',
    };
  }

  if (isClearlyOutOfScope(cleanQ)) {
    const fallback = deterministicAnswerQuestion(cleanQ, facts);
    return { ...fallback, grounded: true };
  }

  if (facts.totalBallsRecorded === 0) {
    const fallback = deterministicAnswerQuestion(cleanQ, facts);
    return { ...fallback, grounded: true };
  }

  const ai = getGemini();
  if (!ai) {
    const fallback = deterministicAnswerQuestion(cleanQ, facts);
    return { ...fallback, grounded: true };
  }

  try {
    const response = await ai.models.generateContent({
      model: config.geminiModel,
      contents: `You are Krikbuzz Live's strictly grounded cricket analyst.
Rules:
1. Answer ONLY from the JSON match facts below.
2. NEVER invent, guess, or extrapolate any number, name, event, or fact not present in the JSON.
3. If the question cannot be answered from the JSON (including predictions, weather, salaries, career stats, history, or unavailable telemetry), start your reply with "REFUSE:" and state briefly that the stored match data does not contain that information.
4. Keep answers concise (1-3 sentences), crisp, and factual.

Question: ${JSON.stringify(cleanQ)}

Match Facts JSON:
${JSON.stringify(facts)}`,
      config: {
        temperature: 0.1,
        maxOutputTokens: 200,
      },
    });

    const raw = (response.text || '').trim();
    if (!raw) {
      return { ...deterministicAnswerQuestion(cleanQ, facts), grounded: true };
    }

    if (raw.toUpperCase().startsWith('REFUSE:')) {
      return {
        answer: raw.slice(7).trim() || "I can't answer that from the stored match data.",
        grounded: true,
        refused: true,
        sources: ['gemini-guardrail'],
        mode: 'gemini',
      };
    }

    // Numeric guardrail: reject any response that introduces ungrounded numbers
    if (!verifyNumericGrounding(raw, facts)) {
      const safe = deterministicAnswerQuestion(cleanQ, facts);
      return { ...safe, grounded: true, guardrailTriggered: true };
    }

    return {
      answer: raw,
      grounded: true,
      refused: false,
      sources: [`scorecard:${facts.matchId}`, `balls:${facts.totalBallsRecorded}`],
      mode: 'gemini',
    };
  } catch {
    return { ...deterministicAnswerQuestion(cleanQ, facts), grounded: true };
  }
}

// =========================================================================
// G2: AI Innings Summary with exactly 3 grounded highlights
// =========================================================================
export function deterministicInningsSummary(inn) {
  const topBat = [...inn.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const bestBowl = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0];
  const bigOver = [...inn.oversSummary].sort((a, b) => b.runs - a.runs)[0];

  const highlights = [
    topBat
      ? `${topBat.name} anchored the innings with ${topBat.runs} (${topBat.balls}, ${topBat.fours}x4, ${topBat.sixes}x6, SR ${topBat.strikeRate}).`
      : `${inn.battingTeam.name} posted ${inn.runs}/${inn.wickets} in ${inn.overs} overs.`,
    bestBowl
      ? `${bestBowl.name} led the attack with ${bestBowl.wickets}/${bestBowl.runs} in ${bestBowl.overs} overs (Econ ${bestBowl.economy}).`
      : `Bowling side conceded ${inn.extras.total} extras across the innings.`,
    bigOver
      ? `Momentum peak: Over ${bigOver.over} yielded ${bigOver.runs} runs (bucket ${getRunBucket(bigOver.runs)}).`
      : `Closing run rate finished at ${inn.runRate} runs per over.`,
  ];

  return {
    headline: `${inn.battingTeam.name} finish on ${inn.runs}/${inn.wickets} (${inn.overs} ov, RR ${inn.runRate})`,
    highlights,
    source: 'grounded-engine',
  };
}

export async function generateInningsSummary(inn) {
  const ai = getGemini();
  if (!ai) {
    return deterministicInningsSummary(inn);
  }

  const packet = {
    innings: inn.innings,
    battingTeam: inn.battingTeam.name,
    bowlingTeam: inn.bowlingTeam.name,
    runs: inn.runs,
    wickets: inn.wickets,
    overs: inn.overs,
    runRate: inn.runRate,
    extras: inn.extras.total,
    topBatters: [...inn.batters].sort((a, b) => b.runs - a.runs).slice(0, 3),
    topBowlers: [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy).slice(0, 3),
    biggestOver: [...inn.oversSummary].sort((a, b) => b.runs - a.runs)[0] || null,
  };

  try {
    const response = await ai.models.generateContent({
      model: config.geminiModel,
      contents: `Summarize this completed cricket innings using ONLY the JSON facts.
Return strict JSON: {"headline": "short summary", "highlights": ["highlight 1", "highlight 2", "highlight 3"]}
Exactly 3 concise factual highlights. Never invent numbers.

JSON: ${JSON.stringify(packet)}`,
      config: { temperature: 0.2, maxOutputTokens: 220 },
    });
    const txt = (response.text || '').trim();
    const match = txt.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      if (parsed.headline && Array.isArray(parsed.highlights) && parsed.highlights.length === 3) {
        return {
          headline: String(parsed.headline),
          highlights: parsed.highlights.map((h) => String(h)),
          source: 'gemini',
        };
      }
    }
  } catch {
    // Fallback below
  }

  return deterministicInningsSummary(inn);
}
