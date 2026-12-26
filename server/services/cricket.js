export const DEMO_MATCH_META = {
  id: 'demo',
  title: 'India vs Australia — 3rd T20I',
  series: 'Border-Gavaskar T20 Trophy',
  format: 'T20I',
  venue: 'Wankhede Stadium, Mumbai',
  maxOvers: 20,
  tossText: 'India won the toss and elected to bat first',
  teamA: {
    code: 'IND',
    name: 'India',
    color: '#10B981',
  },
  teamB: {
    code: 'AUS',
    name: 'Australia',
    color: '#F59E0B',
  },
  squads: {
    IND: [
      'R. Sharma',
      'Y. Jaiswal',
      'V. Kohli',
      'S. Yadav',
      'R. Pant',
      'H. Pandya',
      'R. Jadeja',
      'A. Patel',
      'J. Bumrah',
      'M. Siraj',
      'A. Singh',
    ],
    AUS: [
      'T. Head',
      'M. Marsh',
      'J. Inglis',
      'G. Maxwell',
      'M. Stoinis',
      'T. David',
      'M. Wade',
      'P. Cummins',
      'M. Starc',
      'A. Zampa',
      'J. Hazlewood',
    ],
  },
  bowlers: {
    IND: ['J. Bumrah', 'A. Singh', 'M. Siraj', 'H. Pandya', 'A. Patel', 'R. Jadeja'],
    AUS: ['M. Starc', 'J. Hazlewood', 'P. Cummins', 'A. Zampa', 'G. Maxwell', 'M. Stoinis'],
  },
};

export const DISMISSAL_TYPES = [
  'caught',
  'bowled',
  'lbw',
  'caught & bowled',
  'run out',
  'stumped',
];

export const SHOT_ZONES = [
  'straight down the ground',
  'deep mid-wicket',
  'over long-on',
  'backward point',
  'extra cover',
  'fine leg',
  'square leg',
  'third man',
];

export function formatOvers(legalBalls) {
  const completed = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${completed}.${balls}`;
}

export function getRunBucket(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function isAdjacentBucket(predicted, actual) {
  const order = ['0-5', '6-10', '11+'];
  const i = order.indexOf(predicted);
  const j = order.indexOf(actual);
  if (i === -1 || j === -1) return false;
  return Math.abs(i - j) === 1;
}

export function scorePredictionBucket(predicted, actualRuns) {
  const actualBucket = getRunBucket(actualRuns);
  if (predicted === actualBucket) return { points: 10, actualBucket };
  if (isAdjacentBucket(predicted, actualBucket)) return { points: 3, actualBucket };
  return { points: 0, actualBucket };
}

function emptyBatter(name) {
  return {
    name,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    strikeRate: 0,
    isOut: false,
    dismissal: 'not out',
    onStrike: false,
  };
}

function emptyBowler(name) {
  return {
    name,
    legalBalls: 0,
    overs: '0.0',
    runs: 0,
    wickets: 0,
    dots: 0,
    wides: 0,
    noBalls: 0,
    economy: 0,
  };
}

function buildInningsStats(balls, inningsNum, battingTeam, bowlingTeam, maxOvers) {
  const innBalls = balls.filter((b) => b.innings === inningsNum);
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extrasTotal = 0;
  const extrasBreakdown = { wd: 0, nb: 0, b: 0, lb: 0 };

  const battersMap = new Map();
  const bowlersMap = new Map();
  const overBuckets = new Map();
  const fallOfWickets = [];

  const getOrCreateBatter = (name) => {
    if (!battersMap.has(name)) battersMap.set(name, emptyBatter(name));
    return battersMap.get(name);
  };
  const getOrCreateBowler = (name) => {
    if (!bowlersMap.has(name)) bowlersMap.set(name, emptyBowler(name));
    return bowlersMap.get(name);
  };

  for (const ball of innBalls) {
    runs += ball.totalRuns;
    extrasTotal += ball.extras;
    if (ball.extraType && extrasBreakdown[ball.extraType] !== undefined) {
      extrasBreakdown[ball.extraType] += ball.extras;
    }
    if (ball.isLegal) {
      legalBalls += 1;
    }

    const batter = getOrCreateBatter(ball.batter);
    batter.runs += ball.runsBatter;
    // Wides do not count as a ball faced by the batter
    if (ball.extraType !== 'wd') {
      batter.balls += 1;
    }
    if (ball.runsBatter === 4) batter.fours += 1;
    if (ball.runsBatter === 6) batter.sixes += 1;

    const bowler = getOrCreateBowler(ball.bowler);
    if (ball.isLegal) {
      bowler.legalBalls += 1;
    }
    // Byes and leg-byes are not charged against the bowler
    if (ball.extraType !== 'b' && ball.extraType !== 'lb') {
      bowler.runs += ball.totalRuns;
    }
    if (ball.extraType === 'wd') bowler.wides += 1;
    if (ball.extraType === 'nb') bowler.noBalls += 1;
    if (ball.isLegal && ball.totalRuns === 0 && !ball.isWicket) bowler.dots += 1;

    if (ball.isWicket) {
      wickets += 1;
      const outName = ball.dismissedBatter || ball.batter;
      const outBatter = getOrCreateBatter(outName);
      outBatter.isOut = true;
      outBatter.dismissal =
        ball.dismissalType === 'run out'
          ? `run out (${ball.fielder || 'direct'})`
          : ball.dismissalType === 'caught'
            ? `c ${ball.fielder || 'sub'} b ${ball.bowler}`
            : ball.dismissalType === 'bowled'
              ? `b ${ball.bowler}`
              : ball.dismissalType === 'lbw'
                ? `lbw b ${ball.bowler}`
                : ball.dismissalType === 'stumped'
                  ? `st ${ball.fielder || 'wk'} b ${ball.bowler}`
                  : `c & b ${ball.bowler}`;
      if (ball.dismissalType !== 'run out') {
        bowler.wickets += 1;
      }
      fallOfWickets.push({
        wicket: wickets,
        runs,
        over: ball.overLabel,
        batter: outName,
      });
    }

    if (!overBuckets.has(ball.over)) {
      overBuckets.set(ball.over, {
        over: ball.over,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        balls: [],
        bowler: ball.bowler,
      });
    }
    const ov = overBuckets.get(ball.over);
    ov.runs += ball.totalRuns;
    if (ball.isWicket) ov.wickets += 1;
    if (ball.isLegal) ov.legalBalls += 1;
    ov.balls.push({
      seq: ball.seq,
      eventCode: ball.eventCode,
      runs: ball.totalRuns,
      isWicket: ball.isWicket,
      isLegal: ball.isLegal,
      overLabel: ball.overLabel,
    });
  }

  const batters = [...battersMap.values()].map((b) => ({
    ...b,
    strikeRate: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(1)) : 0,
  }));

  const bowlers = [...bowlersMap.values()].map((bw) => ({
    ...bw,
    overs: formatOvers(bw.legalBalls),
    economy: bw.legalBalls > 0 ? Number(((bw.runs / bw.legalBalls) * 6).toFixed(2)) : 0,
  }));

  const oversSummary = [...overBuckets.values()]
    .sort((a, b) => a.over - b.over)
    .reduce((acc, ov) => {
      const prevRuns = acc.length > 0 ? acc[acc.length - 1].cumulativeRuns : 0;
      const cumulativeRuns = prevRuns + ov.runs;
      acc.push({
        ...ov,
        cumulativeRuns,
        runRate: ov.over > 0 ? Number((cumulativeRuns / ov.over).toFixed(2)) : 0,
        bucket: getRunBucket(ov.runs),
        completed: ov.legalBalls >= 6,
      });
      return acc;
    }, []);

  const runRate = legalBalls > 0 ? Number(((runs / legalBalls) * 6).toFixed(2)) : 0;
  const maxLegalBalls = maxOvers * 6;
  const completedInnings = legalBalls >= maxLegalBalls || wickets >= 10;
  const lastBall = innBalls[innBalls.length - 1] || null;

  // Determine current over & legal balls inside it
  const currentOverNum = Math.floor(legalBalls / 6) + 1;
  const currentOverLegalBalls = legalBalls % 6;
  const currentOverBalls = innBalls.filter((b) => b.over === currentOverNum);

  return {
    innings: inningsNum,
    battingTeam,
    bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate,
    extras: {
      total: extrasTotal,
      ...extrasBreakdown,
    },
    scoreLine: `${runs}/${wickets} (${formatOvers(legalBalls)})`,
    batters,
    bowlers,
    oversSummary,
    fallOfWickets,
    completed: completedInnings,
    totalBallsRecorded: innBalls.length,
    currentOver: {
      over: currentOverNum,
      legalBalls: currentOverLegalBalls,
      balls: currentOverBalls,
      runs: currentOverBalls.reduce((sum, b) => sum + b.totalRuns, 0),
    },
    lastBall,
  };
}

export function computeScorecard(matchRow, balls) {
  const maxOvers = matchRow.max_overs || 20;
  const teamA = {
    code: matchRow.team_a_code,
    name: matchRow.team_a_name,
    color: matchRow.team_a_color,
  };
  const teamB = {
    code: matchRow.team_b_code,
    name: matchRow.team_b_name,
    color: matchRow.team_b_color,
  };

  const metadata = JSON.parse(matchRow.metadata_json || '{}');
  const firstBat = metadata.battingFirstCode === teamB.code ? teamB : teamA;
  const secondBat = firstBat.code === teamA.code ? teamB : teamA;

  const inn1 = buildInningsStats(balls, 1, firstBat, secondBat, maxOvers);
  const inn2 = buildInningsStats(balls, 2, secondBat, firstBat, maxOvers);

  const hasInn2 = inn2.totalBallsRecorded > 0;
  const target = inn1.completed || hasInn2 ? inn1.runs + 1 : null;
  const chasedDown = target !== null && inn2.runs >= target;

  let activeInningsNum = 1;
  if (hasInn2 || inn1.completed) {
    activeInningsNum = 2;
  }

  const active = activeInningsNum === 1 ? inn1 : inn2;
  const isCompleted = chasedDown || (activeInningsNum === 2 && inn2.completed);

  let requiredRunRate = null;
  let ballsRemaining = maxOvers * 6 - active.legalBalls;
  let runsNeeded = null;
  let statusText = matchRow.toss_text;

  if (chasedDown) {
    statusText = `${secondBat.name} won by ${10 - inn2.wickets} wickets`;
    runsNeeded = 0;
    ballsRemaining = Math.max(0, ballsRemaining);
  } else if (isCompleted) {
    if (inn2.runs === inn1.runs) {
      statusText = 'Match Tied! Super Over pending';
    } else {
      statusText = `${firstBat.name} won by ${inn1.runs - inn2.runs} runs`;
    }
    runsNeeded = Math.max(0, (target ?? 0) - inn2.runs);
  } else if (activeInningsNum === 2 && target !== null) {
    runsNeeded = Math.max(0, target - inn2.runs);
    requiredRunRate =
      ballsRemaining > 0 ? Number(((runsNeeded / ballsRemaining) * 6).toFixed(2)) : 0;
    statusText = `${secondBat.code} need ${runsNeeded} off ${ballsRemaining} balls`;
  } else if (active.totalBallsRecorded > 0) {
    const projected = Math.round(active.runRate * maxOvers);
    statusText = `${firstBat.code} projected ${projected} • RR ${active.runRate.toFixed(2)}`;
  }

  // Active crease players (best-effort derived from last ball + not out batters)
  const battingSquad = (metadata.squads && metadata.squads[active.battingTeam.code]) || [];
  const bowlingList = (metadata.bowlers && metadata.bowlers[active.bowlingTeam.code]) || [];

  const notOutBatters = active.batters.filter((b) => !b.isOut);
  let activeBatters = notOutBatters.slice(-2);

  if (active.lastBall) {
    const strikerName = active.lastBall.batter;
    const nonStrikerName = active.lastBall.nonStriker;
    const preferred = [strikerName, nonStrikerName]
      .map((name) => active.batters.find((b) => b.name === name && !b.isOut))
      .filter(Boolean);
    if (preferred.length === 2) {
      activeBatters = preferred;
    } else if (preferred.length === 1) {
      const next = battingSquad.find(
        (p) => p !== preferred[0].name && !active.batters.find((b) => b.name === p && b.isOut)
      );
      activeBatters = [preferred[0]];
      if (next) {
        const existing = active.batters.find((b) => b.name === next);
        activeBatters.push(existing || emptyBatter(next));
      }
    }
  } else if (activeBatters.length === 0 && battingSquad.length >= 2) {
    activeBatters = [emptyBatter(battingSquad[0]), emptyBatter(battingSquad[1])];
  }

  if (activeBatters[0]) activeBatters[0] = { ...activeBatters[0], onStrike: true };

  const currentBowlerName =
    active.lastBall?.bowler || bowlingList[0] || 'Bowler';
  const currentBowler =
    active.bowlers.find((b) => b.name === currentBowlerName) || emptyBowler(currentBowlerName);

  // Simple transparent win probability model relative to innings 1 batting team
  let firstBatWinProb = 50;
  if (chasedDown) {
    firstBatWinProb = 0;
  } else if (isCompleted) {
    firstBatWinProb = inn1.runs > inn2.runs ? 100 : inn1.runs < inn2.runs ? 0 : 50;
  } else if (activeInningsNum === 1) {
    const par = 8.4 * (active.legalBalls / 6);
    const delta = active.runs - par - active.wickets * 7;
    firstBatWinProb = Math.round(Math.max(15, Math.min(88, 52 + delta * 1.15)));
  } else if (target !== null && ballsRemaining > 0) {
    const rrrDiff = (requiredRunRate ?? 8) - 8.5;
    const wktBonus = (active.wickets - 3) * 7;
    firstBatWinProb = Math.round(Math.max(4, Math.min(96, 50 + rrrDiff * 8 + wktBonus)));
  }
  const teamAWinProb = firstBat.code === teamA.code ? firstBatWinProb : 100 - firstBatWinProb;

  // Next open prediction over (roll smoothly into Innings 2 Over 1 during Innings 1 Over 20)
  let targetInnings = activeInningsNum;
  let nextPredictionOver =
    active.currentOver.balls.length === 0
      ? active.currentOver.over
      : active.currentOver.over + 1;
  let predictionOpen = !isCompleted && nextPredictionOver <= maxOvers;
  if (!isCompleted && activeInningsNum === 1 && nextPredictionOver > maxOvers) {
    targetInnings = 2;
    nextPredictionOver = 1;
    predictionOpen = true;
  }

  return {
    matchId: matchRow.id,
    title: matchRow.title,
    series: matchRow.series,
    format: matchRow.format,
    venue: matchRow.venue,
    status: isCompleted ? 'completed' : active.totalBallsRecorded > 0 ? 'live' : matchRow.status,
    maxOvers,
    tossText: matchRow.toss_text,
    statusText,
    teamA,
    teamB,
    activeInnings: activeInningsNum,
    target,
    runsNeeded,
    ballsRemaining: Math.max(0, ballsRemaining),
    requiredRunRate,
    lastSeq: balls.length > 0 ? balls[balls.length - 1].seq : 0,
    // Top-level convenience fields matching M2 exact wording
    runs: active.runs,
    wickets: active.wickets,
    overs: active.overs,
    legalBalls: active.legalBalls,
    runRate: active.runRate,
    scoreLine: `${active.battingTeam.code} ${active.runs}/${active.wickets} (${active.overs})`,
    currentOver: active.currentOver,
    activeBatters,
    currentBowler,
    winProbability: {
      [teamA.code]: teamAWinProb,
      [teamB.code]: 100 - teamAWinProb,
    },
    predictionTarget: {
      innings: targetInnings,
      over: nextPredictionOver,
      open: predictionOpen,
      locked: !predictionOpen,
      ballsLeftInCurrentOver: Math.max(0, 6 - active.currentOver.legalBalls),
    },
    squads: metadata.squads || DEMO_MATCH_META.squads,
    bowlers: metadata.bowlers || DEMO_MATCH_META.bowlers,
    innings: [inn1, inn2],
  };
}

export function getMatchSummary(matchRow, balls) {
  const sc = computeScorecard(matchRow, balls);
  return {
    id: matchRow.id,
    title: matchRow.title,
    series: matchRow.series,
    format: matchRow.format,
    venue: matchRow.venue,
    status: sc.status,
    maxOvers: sc.maxOvers,
    teamA: sc.teamA,
    teamB: sc.teamB,
    activeInnings: sc.activeInnings,
    runs: sc.runs,
    wickets: sc.wickets,
    overs: sc.overs,
    runRate: sc.runRate,
    target: sc.target,
    requiredRunRate: sc.requiredRunRate,
    scoreLine: sc.scoreLine,
    statusText: sc.statusText,
    lastSeq: sc.lastSeq,
    updatedAt: matchRow.updated_at,
  };
}
