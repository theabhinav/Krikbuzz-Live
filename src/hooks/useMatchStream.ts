import { useEffect, useRef, useState, useCallback } from 'react';
import { api, cacheOfflineScorecard, getOfflineScorecard, getWsBaseUrl } from '../services/api';
import type {
  BallEvent,
  ChatMessage,
  InningsSummary,
  LeaderboardEntry,
  Scorecard,
} from '../types';

export type ConnectionState = 'connecting' | 'live' | 'replaying' | 'reconnecting' | 'offline';

export interface ToastNotice {
  id: string;
  kind: 'wicket' | 'boundary' | 'prediction' | 'info' | 'summary';
  title: string;
  body: string;
}

interface UseMatchStreamOptions {
  matchId: string;
  onWicket?: (ball: BallEvent) => void;
  onBoundary?: (ball: BallEvent) => void;
  onPredictionScored?: (payload: { innings: number; over: number; results: Array<{ userId: string; points: number; actualRuns: number; actualBucket: string }> }) => void;
}

function getBrowserClientId(): string {
  const key = 'krikbuzz_viewer_id';
  try {
    let id = localStorage.getItem(key);
    if (!id) {
      id = `web-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return `web-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function createTabId(): string {
  // Always generate in-memory per tab mount so duplicated Chrome/Edge tabs
  // (which clone sessionStorage) never evict each other's WebSocket.
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `tab-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `tab-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
}

export function useMatchStream({
  matchId,
  onWicket,
  onBoundary,
  onPredictionScored,
}: UseMatchStreamOptions) {
  const [scorecard, setScorecard] = useState<Scorecard | null>(() => getOfflineScorecard(matchId));
  const [balls, setBalls] = useState<BallEvent[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [summaries, setSummaries] = useState<InningsSummary[]>([]);
  const [viewerCount, setViewerCount] = useState(1);
  const [socketCount, setSocketCount] = useState(1);
  const [instanceId, setInstanceId] = useState<string>('hub-1');
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [replayedCount, setReplayedCount] = useState(0);
  const [lastFlash, setLastFlash] = useState<'none' | 'score' | 'wicket' | 'boundary'>('none');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [circlePing, setCirclePing] = useState<{ circleId: string; ts: number } | null>(null);
  const [predictionVersion, setPredictionVersion] = useState(0);

  const lastSeqRef = useRef<number>(0);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const attemptsRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);
  const onWicketRef = useRef(onWicket);
  const onBoundaryRef = useRef(onBoundary);
  const onPredictionRef = useRef(onPredictionScored);

  onWicketRef.current = onWicket;
  onBoundaryRef.current = onBoundary;
  onPredictionRef.current = onPredictionScored;

  const pushToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    setToast({ ...notice, id: `${Date.now()}-${Math.random()}` });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  // Auto-dismiss toast after 4.5s
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Trigger brief flash animation on hero scoreboard (clears prior timer cleanly)
  const triggerFlash = useCallback((kind: 'score' | 'wicket' | 'boundary') => {
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    setLastFlash(kind);
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      setLastFlash('none');
    }, 850);
  }, []);

  // Load initial REST state (chat + offline-cached match fallback)
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    lastSeqRef.current = 0;

    Promise.all([
      api.getMatch(matchId),
      api.getChat(matchId, 50),
      api.getLeaderboard(matchId),
    ])
      .then(([matchRes, chatRes, lbRes]) => {
        if (!active) return;
        setScorecard(matchRes.match);
        setSummaries(matchRes.inningsSummaries || []);
        cacheOfflineScorecard(matchId, matchRes.match);
        setChat(chatRes.messages);
        setLeaderboard(lbRes.leaderboard);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        const cached = getOfflineScorecard(matchId);
        if (cached) {
          setScorecard(cached);
          setConnection('offline');
        } else {
          setError(err instanceof Error ? err.message : 'Unable to load match data.');
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [matchId]);

  // Connect WebSocket with deterministic ?since=<lastSeq> replay, single-socket guard,
  // and cross-tab BroadcastChannel sync so multiple tabs update simultaneously.
  useEffect(() => {
    mountedRef.current = true;
    const clientId = getBrowserClientId();
    const tabId = createTabId();
    const channel =
      typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel(`krikbuzz_live_${matchId}`)
        : null;

    const handleEvent = (msg: Record<string, unknown>, fromBroadcast = false) => {
      if (!mountedRef.current) return;

      if (msg.type === 'snapshot') {
        const snapScorecard = msg.scorecard as Scorecard | undefined;
        const didResetWhileAway =
          msg.matchReset === true ||
          (snapScorecard !== undefined &&
            lastSeqRef.current > 0 &&
            snapScorecard.lastSeq < lastSeqRef.current);

        if (didResetWhileAway) {
          lastSeqRef.current = 0;
          setChat([]);
          setBalls([]);
          setSummaries([]);
        }
        if (snapScorecard) {
          setScorecard(snapScorecard);
          cacheOfflineScorecard(matchId, snapScorecard);
        }
        if (Array.isArray(msg.leaderboard)) setLeaderboard(msg.leaderboard as LeaderboardEntry[]);
        if (Array.isArray(msg.inningsSummaries)) setSummaries(msg.inningsSummaries as InningsSummary[]);
        if (typeof msg.viewerCount === 'number') setViewerCount(msg.viewerCount);
        if (typeof msg.socketCount === 'number') setSocketCount(msg.socketCount);
        if (typeof msg.instanceId === 'string') setInstanceId(msg.instanceId);
        if (Array.isArray(msg.recentBalls) && (didResetWhileAway || lastSeqRef.current === 0)) {
          const recent = msg.recentBalls as BallEvent[];
          const sorted = [...recent].sort((a, b) => b.seq - a.seq);
          setBalls(sorted);
          if (recent.length > 0) {
            lastSeqRef.current = Math.max(
              lastSeqRef.current,
              ...recent.map((b) => b.seq)
            );
          } else if (snapScorecard) {
            lastSeqRef.current = snapScorecard.lastSeq;
          }
        }
        setLoading(false);
        return;
      }

      if (msg.type === 'replay_complete') {
        const count = Number(msg.replayedCount || 0);
        setReplayedCount(count);
        setConnection('live');
        if (count > 0) {
          pushToast({
            kind: 'info',
            title: 'Caught up live',
            body: `Replayed ${count} missed ball${count === 1 ? '' : 's'} in order.`,
          });
        }
        return;
      }

      if (msg.type === 'ball' && msg.ball) {
        const ball = msg.ball as BallEvent;
        if (ball.seq > lastSeqRef.current) {
          lastSeqRef.current = ball.seq;
        }
        setBalls((prev) => {
          if (prev.some((b) => b.seq === ball.seq)) return prev;
          return [ball, ...prev].slice(0, 120);
        });
        if (msg.scorecard) {
          setScorecard(msg.scorecard as Scorecard);
          cacheOfflineScorecard(matchId, msg.scorecard as Scorecard);
        }
        if (!msg.replayed && !fromBroadcast) {
          if (ball.isWicket) {
            triggerFlash('wicket');
            onWicketRef.current?.(ball);
            pushToast({
              kind: 'wicket',
              title: `WICKET! ${ball.dismissedBatter || ball.batter}`,
              body: `${ball.dismissalType || 'out'} • ${ball.bowler} at ${ball.overLabel}`,
            });
          } else if (ball.runsBatter === 6 || ball.runsBatter === 4) {
            triggerFlash('boundary');
            onBoundaryRef.current?.(ball);
            pushToast({
              kind: 'boundary',
              title: ball.runsBatter === 6 ? 'MASSIVE SIX!' : 'CRACKING FOUR!',
              body: `${ball.batter} off ${ball.bowler} (${ball.overLabel})`,
            });
          } else {
            triggerFlash('score');
          }
          channel?.postMessage(msg);
        } else if (fromBroadcast && !msg.replayed) {
          triggerFlash(ball.isWicket ? 'wicket' : ball.runsBatter >= 4 ? 'boundary' : 'score');
        }
        return;
      }

      if (msg.type === 'commentary') {
        setBalls((prev) =>
          prev.map((b) =>
            b.seq === msg.seq
              ? {
                  ...b,
                  commentary: String(msg.commentary ?? ''),
                  commentarySource: String(msg.source ?? ''),
                }
              : b
          )
        );
        if (!fromBroadcast) channel?.postMessage(msg);
        return;
      }

      if (msg.type === 'chat' && msg.message) {
        const chatMsg = msg.message as ChatMessage;
        setChat((prev) => {
          if (prev.some((m) => m.id === chatMsg.id)) return prev;
          return [...prev, chatMsg].slice(-120);
        });
        if (!fromBroadcast) channel?.postMessage(msg);
        return;
      }

      if (msg.type === 'circle_ping' && typeof msg.circleId === 'string') {
        setCirclePing({ circleId: msg.circleId, ts: Date.now() });
        if (!fromBroadcast) channel?.postMessage(msg);
        return;
      }

      if (msg.type === 'leaderboard' && Array.isArray(msg.leaderboard)) {
        setLeaderboard(msg.leaderboard as LeaderboardEntry[]);
        if (!fromBroadcast) channel?.postMessage(msg);
        return;
      }

      if (msg.type === 'prediction_result') {
        setPredictionVersion((v) => v + 1);
        onPredictionRef.current?.(
          msg as {
            innings: number;
            over: number;
            results: Array<{
              userId: string;
              points: number;
              actualRuns: number;
              actualBucket: string;
            }>;
          }
        );
        if (!fromBroadcast) channel?.postMessage(msg);
        return;
      }

      if (msg.type === 'innings_summary' && msg.summary) {
        const sum = msg.summary as InningsSummary;
        setSummaries((prev) => {
          if (prev.some((s) => s.innings === sum.innings)) return prev;
          return [...prev, sum];
        });
        if (!fromBroadcast) {
          pushToast({
            kind: 'summary',
            title: `Innings ${sum.innings} Complete`,
            body: sum.headline,
          });
          channel?.postMessage(msg);
        }
        return;
      }

      if (msg.type === 'presence' && typeof msg.viewerCount === 'number') {
        setViewerCount(msg.viewerCount);
        if (typeof msg.socketCount === 'number') setSocketCount(msg.socketCount);
        return;
      }

      if (msg.type === 'reset') {
        lastSeqRef.current = 0;
        setReplayedCount(0);
        setBalls([]);
        setChat([]);
        setSummaries([]);
        setLeaderboard((msg.leaderboard as LeaderboardEntry[]) || []);
        if (msg.scorecard) {
          setScorecard(msg.scorecard as Scorecard);
          cacheOfflineScorecard(matchId, msg.scorecard as Scorecard);
        }
        if (!fromBroadcast) {
          pushToast({
            kind: 'info',
            title: 'New Match Started',
            body: typeof msg.tossText === 'string' ? msg.tossText : 'Fresh innings & lounge ready.',
          });
          channel?.postMessage(msg);
        }
      }
    };

    if (channel) {
      channel.onmessage = (e) => {
        if (e.data && typeof e.data === 'object') {
          handleEvent(e.data as Record<string, unknown>, true);
        }
      };
    }

    const connect = () => {
      if (!mountedRef.current) return;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (!navigator.onLine) {
        setConnection('offline');
        reconnectTimerRef.current = window.setTimeout(connect, 2500);
        return;
      }

      // Close any existing socket before opening a new one (prevents duplicate WS per tab)
      const prev = wsRef.current;
      if (prev && (prev.readyState === WebSocket.OPEN || prev.readyState === WebSocket.CONNECTING)) {
        wsRef.current = null;
        prev.close();
      }

      const since = lastSeqRef.current;
      const base = `${getWsBaseUrl()}?matchId=${encodeURIComponent(matchId)}&clientId=${encodeURIComponent(clientId)}&tabId=${encodeURIComponent(tabId)}`;
      const wsUrl = since > 0 ? `${base}&since=${since}` : base;

      setConnection(since > 0 ? 'reconnecting' : 'connecting');

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (ws !== wsRef.current) {
          ws.close();
          return;
        }
        attemptsRef.current = 0;
        if (since > 0) setConnection('replaying');
        else setConnection('live');
      };

      ws.onmessage = (event) => {
        if (ws !== wsRef.current || !mountedRef.current) return;
        try {
          handleEvent(JSON.parse(event.data) as Record<string, unknown>, false);
        } catch {
          // ignore malformed frame
        }
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };

      ws.onclose = () => {
        if (ws !== wsRef.current || !mountedRef.current) return;
        wsRef.current = null;
        const attempt = attemptsRef.current++;
        const delay = Math.min(8000, 500 * Math.pow(1.6, attempt));
        setConnection(navigator.onLine ? 'reconnecting' : 'offline');
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };
    };

    const handleOnline = () => {
      if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
        connect();
      }
    };
    const handleOffline = () => {
      setConnection('offline');
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
          connect();
        }
      }
    };

    const handlePageHide = () => {
      const current = wsRef.current;
      wsRef.current = null;
      try {
        current?.close(1000, 'Tab closed');
      } catch {
        // ignore
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pagehide', handlePageHide);
    document.addEventListener('visibilitychange', handleVisibility);

    connect();

    return () => {
      mountedRef.current = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pagehide', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      const current = wsRef.current;
      wsRef.current = null;
      current?.close();
      channel?.close();
    };
  }, [matchId, pushToast, triggerFlash]);

  const simulateDropAndCatchUp = useCallback(() => {
    // Handy dev/demo button or keyboard action to verify replay visually
    wsRef.current?.close();
  }, []);

  return {
    scorecard,
    balls,
    chat,
    leaderboard,
    summaries,
    viewerCount,
    socketCount,
    instanceId,
    connection,
    replayedCount,
    lastFlash,
    error,
    loading,
    toast,
    clearToast,
    pushToast,
    setLeaderboard,
    setChat,
    circlePing,
    predictionVersion,
    simulateDropAndCatchUp,
  };
}
