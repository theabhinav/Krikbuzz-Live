export type UserRole = 'fan' | 'admin';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt?: string;
}

export interface TeamInfo {
  code: string;
  name: string;
  color: string;
}

export interface BatterStats {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissal: string;
  onStrike?: boolean;
}

export interface BowlerStats {
  name: string;
  legalBalls: number;
  overs: string;
  runs: number;
  wickets: number;
  dots: number;
  wides: number;
  noBalls: number;
  economy: number;
}

export interface OverBallChip {
  seq: number;
  eventCode: string;
  runs: number;
  isWicket: boolean;
  isLegal: boolean;
  overLabel: string;
}

export interface OverSummary {
  over: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  cumulativeRuns: number;
  runRate: number;
  bucket: '0-5' | '6-10' | '11+';
  completed: boolean;
  bowler: string;
  balls: OverBallChip[];
}

export interface FallOfWicket {
  wicket: number;
  runs: number;
  over: string;
  batter: string;
}

export interface InningsStats {
  innings: number;
  battingTeam: TeamInfo;
  bowlingTeam: TeamInfo;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: {
    total: number;
    wd: number;
    nb: number;
    b: number;
    lb: number;
  };
  scoreLine: string;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  oversSummary: OverSummary[];
  fallOfWickets: FallOfWicket[];
  completed: boolean;
  totalBallsRecorded: number;
  currentOver: {
    over: number;
    legalBalls: number;
    balls: BallEvent[];
    runs: number;
  };
}

export interface Scorecard {
  matchId: string;
  title: string;
  series: string;
  format: string;
  venue: string;
  status: 'upcoming' | 'live' | 'innings_break' | 'completed';
  maxOvers: number;
  tossText: string;
  statusText: string;
  teamA: TeamInfo;
  teamB: TeamInfo;
  activeInnings: number;
  target: number | null;
  runsNeeded: number | null;
  ballsRemaining: number;
  requiredRunRate: number | null;
  lastSeq: number;
  runs: number;
  wickets: number;
  overs: string;
  legalBalls: number;
  runRate: number;
  scoreLine: string;
  currentOver: {
    over: number;
    legalBalls: number;
    balls: BallEvent[];
    runs: number;
  };
  activeBatters: BatterStats[];
  currentBowler: BowlerStats;
  winProbability: Record<string, number>;
  predictionTarget: {
    innings: number;
    over: number;
    open: boolean;
    locked: boolean;
    ballsLeftInCurrentOver: number;
  };
  innings: InningsStats[];
  squads?: Record<string, string[]>;
  bowlers?: Record<string, string[]>;
}

export interface MatchSummary {
  id: string;
  title: string;
  series: string;
  format: string;
  venue: string;
  status: string;
  teamA: TeamInfo;
  teamB: TeamInfo;
  scoreLine: string;
  statusText: string;
  runRate: number;
  overs: string;
  lastSeq: number;
}

export interface BallEvent {
  seq: number;
  matchId: string;
  innings: number;
  over: number;
  ballInOver: number;
  overLabel: string;
  isLegal: boolean;
  batter: string;
  nonStriker: string;
  bowler: string;
  runsBatter: number;
  extras: number;
  extraType: string | null;
  runs: number;
  totalRuns: number;
  isWicket: boolean;
  dismissalType: string | null;
  dismissedBatter: string | null;
  fielder: string | null;
  eventCode: string;
  rawSummary: string;
  commentary: string | null;
  commentarySource: string | null;
  shotZone: string | null;
  timestamp: string;
  replayed?: boolean;
}

export interface PredictionRecord {
  id: string;
  matchId: string;
  userId: string;
  innings: number;
  over: number;
  bucket: '0-5' | '6-10' | '11+';
  actualRuns: number | null;
  actualBucket: string | null;
  pointsAwarded: number | null;
  status: 'pending' | 'scored';
  createdAt: string;
  scoredAt: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
  totalPredictions: number;
  scoredPredictions: number;
  exactHits: number;
  closeHits: number;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  text: string;
  createdAt: string;
}

export interface InningsSummary {
  id: string;
  matchId: string;
  innings: number;
  battingTeam: string;
  scoreLine: string;
  headline: string;
  highlights: string[];
  source: string;
  createdAt: string;
}

export interface AiStatus {
  provider: string;
  model: string;
  geminiConfigured: boolean;
  features: Record<string, boolean>;
}

export interface HealthInfo {
  status: string;
  instanceId: string;
  uptimeSec: number;
  pubsub: {
    mode: string;
    instanceId: string;
    redisConfigured: boolean;
    connected: boolean;
  };
  ws: {
    instanceId: string;
    totalConnections: number;
    rooms: Record<string, number>;
  };
  ai: AiStatus;
}

export interface AskResponse {
  answer: string;
  grounded: boolean;
  refused: boolean;
  sources: string[];
  mode: string;
  guardrailTriggered?: boolean;
}

export interface SocialCircleMember {
  id: string;
  name: string;
  role: UserRole;
  joinedAt: string;
}

export interface SocialCircle {
  id: string;
  matchId: string;
  name: string;
  inviteCode: string;
  creatorId: string;
  createdAt: string;
  maxMembers: number;
  memberCount: number;
  members: SocialCircleMember[];
  lastMessage: {
    userName: string;
    text: string;
    createdAt: string;
  } | null;
}

export interface SocialCircleMessage {
  id: string;
  circleId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  text: string;
  createdAt: string;
}

export type ActiveTab = 'live' | 'predict' | 'chat' | 'social' | 'ask' | 'scorecard' | 'squads' | 'admin';
