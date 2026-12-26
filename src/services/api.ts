import type {
  AskResponse,
  BallEvent,
  ChatMessage,
  HealthInfo,
  InningsSummary,
  LeaderboardEntry,
  MatchSummary,
  PredictionRecord,
  Scorecard,
  SocialCircle,
  SocialCircleMessage,
  User,
} from '../types';

const TOKEN_KEY = 'krikbuzz_token';
const USER_KEY = 'krikbuzz_user';

// Supports split deployment (e.g. Vercel frontend + Railway/Koyeb/Fly/HF backend).
// Falls back to same-origin relative paths when VITE_API_URL is unset.
const API_BASE = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

export function getApiUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path;
}

export function getWsBaseUrl(): string {
  const explicit = (import.meta.env.VITE_WS_URL || '').trim().replace(/\/+$/, '');
  if (explicit) return explicit;
  if (API_BASE) {
    return `${API_BASE.replace(/^http/i, 'ws')}/ws`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function getStoredToken(): string | null {
  try {
    const tabToken = sessionStorage.getItem(TOKEN_KEY);
    if (tabToken) return tabToken;
    const saved = localStorage.getItem(TOKEN_KEY);
    if (saved) sessionStorage.setItem(TOKEN_KEY, saved);
    return saved;
  } catch {
    return null;
  }
}

export function getStoredUser(): User | null {
  try {
    const tabRaw = sessionStorage.getItem(USER_KEY);
    if (tabRaw) return JSON.parse(tabRaw) as User;
    const savedRaw = localStorage.getItem(USER_KEY);
    if (savedRaw) {
      sessionStorage.setItem(USER_KEY, savedRaw);
      return JSON.parse(savedRaw) as User;
    }
    return null;
  } catch {
    return null;
  }
}

export function storeAuth(token: string, user: User): void {
  try {
    // Isolate active session per browser tab so two tabs logged into different
    // accounts in the same browser never overwrite each other's Bearer token.
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // ignore storage quota issues
  }
}

export function clearAuth(): void {
  try {
    const tabToken = sessionStorage.getItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    if (!tabToken || localStorage.getItem(TOKEN_KEY) === tabToken) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    }
  } catch {
    // ignore
  }
}

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(getApiUrl(path), { ...options, headers });
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // non-json response
  }

  if (!res.ok) {
    const msg =
      typeof data.error === 'string'
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new ApiError(msg, res.status, data);
  }
  return data as T;
}

export const api = {
  health: () => request<HealthInfo>('/api/health'),

  signup: (payload: { email: string; password: string; name: string }) =>
    request<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => request<{ user: User }>('/api/auth/me'),

  getMatches: () => request<{ matches: MatchSummary[] }>('/api/matches'),

  getMatch: (matchId: string) =>
    request<{ match: Scorecard; inningsSummaries: InningsSummary[] }>(
      `/api/matches/${encodeURIComponent(matchId)}`
    ),

  getBallsSince: (matchId: string, since: number) =>
    request<{ balls: BallEvent[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`
    ),

  placePrediction: (
    matchId: string,
    payload: { innings: number; over: number; bucket: '0-5' | '6-10' | '11+' }
  ) =>
    request<{ prediction: PredictionRecord }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  getMyPredictions: (matchId: string) =>
    request<{ predictions: PredictionRecord[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions/me`
    ),

  getLeaderboard: (matchId: string) =>
    request<{ leaderboard: LeaderboardEntry[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`
    ),

  getChat: (matchId: string, limit = 50) =>
    request<{ messages: ChatMessage[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat?limit=${limit}`
    ),

  postChat: (matchId: string, text: string) =>
    request<{ message: ChatMessage; rateLimitRemaining: number }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
      { method: 'POST', body: JSON.stringify({ text }) }
    ),

  askMatch: (matchId: string, question: string) =>
    request<AskResponse>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  simulate: (
    matchId: string,
    payload: { outcome?: string; count?: number; reset?: boolean; paused?: boolean }
  ) =>
    request<{ ball?: BallEvent; balls?: BallEvent[]; scorecard?: Scorecard; paused?: boolean; reset?: boolean }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  getCircles: (matchId: string) =>
    request<{ circles: SocialCircle[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/circles`
    ),

  createCircle: (matchId: string, name: string) =>
    request<{ circle: SocialCircle }>(
      `/api/matches/${encodeURIComponent(matchId)}/circles`,
      { method: 'POST', body: JSON.stringify({ name }) }
    ),

  joinCircle: (matchId: string, inviteCode: string) =>
    request<{ circle: SocialCircle; alreadyMember?: boolean }>(
      `/api/matches/${encodeURIComponent(matchId)}/circles/join`,
      { method: 'POST', body: JSON.stringify({ inviteCode }) }
    ),

  getCircleMessages: (matchId: string, circleId: string, limit = 60) =>
    request<{ messages: SocialCircleMessage[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/circles/${encodeURIComponent(circleId)}/messages?limit=${limit}`
    ),

  postCircleMessage: (matchId: string, circleId: string, text: string) =>
    request<{ message: SocialCircleMessage; rateLimitRemaining: number }>(
      `/api/matches/${encodeURIComponent(matchId)}/circles/${encodeURIComponent(circleId)}/messages`,
      { method: 'POST', body: JSON.stringify({ text }) }
    ),

  leaveCircle: (matchId: string, circleId: string) =>
    request<{ left: boolean }>(
      `/api/matches/${encodeURIComponent(matchId)}/circles/${encodeURIComponent(circleId)}/leave`,
      { method: 'DELETE' }
    ),
};

// Offline scorecard cache helpers (Bonus PWA requirement)
export function cacheOfflineScorecard(matchId: string, scorecard: Scorecard): void {
  try {
    localStorage.setItem(`krikbuzz_offline_scorecard_${matchId}`, JSON.stringify(scorecard));
  } catch {
    // ignore
  }
}

export function getOfflineScorecard(matchId: string): Scorecard | null {
  try {
    const raw = localStorage.getItem(`krikbuzz_offline_scorecard_${matchId}`);
    return raw ? (JSON.parse(raw) as Scorecard) : null;
  } catch {
    return null;
  }
}
