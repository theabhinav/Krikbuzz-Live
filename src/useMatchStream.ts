import { useEffect, useRef, useState, useCallback } from 'react';
import { api, cacheOfflineScorecard, getOfflineScorecard } from './api';
import type {
  BallEvent,
  ChatMessage,
  InningsSummary,
  LeaderboardEntry,
  Scorecard,
} from './types';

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
  const [instanceId, setInstanceId] = useState<string>('hub-1');
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [replayedCount, setReplayedCount] = useState(0);
  const [lastFlash, setLastFlash] = useState<'none' | 'score' | 'wicket' | 'boundary'>('none');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const lastSeqRef = useRef<number>(0);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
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

  // Trigger brief flash animation on hero scoreboard
  const triggerFlash = useCallback((kind: 'score' | 'wicket' | 'boundary') => {
    setLastFlash(kind);
    window.setTimeout(() => setLastFlash('none'), 850);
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

  // Connect WebSocket with deterministic ?since=<lastSeq> replay on reconnect
  useEffect(() => {
    mountedRef.current = true;

    const connect = () => {
      if (!mountedRef.current) return;
      if (!navigator.onLine) {
        setConnection('offline');
        reconnectTimerRef.current = window.setTimeout(connect, 2500);
        return;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const since = lastSeqRef.current;
      const wsUrl =
        since > 0
          ? `${protocol}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`
          : `${protocol}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}`;

      setConnection(since > 0 ? 'reconnecting' : 'connecting');

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        attemptsRef.current = 0;
        if (since > 0) setConnection('replaying');
        else setConnection('live');
      };

      ws.onmessage = (event) => {
        if (!mountedRef.current) return;
        try {
          const msg = JSON.parse(event.data);

          if (msg.type === 'snapshot') {
            if (msg.scorecard) {
              setScorecard(msg.scorecard);
              cacheOfflineScorecard(matchId, msg.scorecard);
            }
            if (Array.isArray(msg.leaderboard)) setLeaderboard(msg.leaderboard);
            if (Array.isArray(msg.inningsSummaries)) setSummaries(msg.inningsSummaries);
            if (typeof msg.viewerCount === 'number') setViewerCount(msg.viewerCount);
            if (msg.instanceId) setInstanceId(msg.instanceId);
            if (Array.isArray(msg.recentBalls) && lastSeqRef.current === 0) {
              const sorted = [...msg.recentBalls].sort((a, b) => b.seq - a.seq);
              setBalls(sorted);
              if (msg.recentBalls.length > 0) {
                lastSeqRef.current = Math.max(
                  lastSeqRef.current,
                  ...msg.recentBalls.map((b: BallEvent) => b.seq)
                );
              }
            }
            setLoading(false);
            return;
          }

          if (msg.type === 'replay_complete') {
            setReplayedCount(Number(msg.replayedCount || 0));
            setConnection('live');
            if (msg.replayedCount > 0) {
              pushToast({
                kind: 'info',
                title: 'Caught up live',
                body: `Replayed ${msg.replayedCount} missed ball${msg.replayedCount === 1 ? '' : 's'} in order.`,
              });
            }
            return;
          }

          if (msg.type === 'ball' && msg.ball) {
            const ball: BallEvent = msg.ball;
            if (ball.seq > lastSeqRef.current) {
              lastSeqRef.current = ball.seq;
            }
            setBalls((prev) => {
              if (prev.some((b) => b.seq === ball.seq)) return prev;
              return [ball, ...prev].slice(0, 120);
            });
            if (msg.scorecard) {
              setScorecard(msg.scorecard);
              cacheOfflineScorecard(matchId, msg.scorecard);
            }
            if (!msg.replayed) {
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
            }
            return;
          }

          if (msg.type === 'commentary') {
            setBalls((prev) =>
              prev.map((b) =>
                b.seq === msg.seq
                  ? { ...b, commentary: msg.commentary, commentarySource: msg.source }
                  : b
              )
            );
            return;
          }

          if (msg.type === 'chat' && msg.message) {
            setChat((prev) => {
              if (prev.some((m) => m.id === msg.message.id)) return prev;
              return [...prev, msg.message].slice(-120);
            });
            return;
          }

          if (msg.type === 'leaderboard' && Array.isArray(msg.leaderboard)) {
            setLeaderboard(msg.leaderboard);
            return;
          }

          if (msg.type === 'prediction_result') {
            onPredictionRef.current?.(msg);
            return;
          }

          if (msg.type === 'innings_summary' && msg.summary) {
            setSummaries((prev) => {
              if (prev.some((s) => s.innings === msg.summary.innings)) return prev;
              return [...prev, msg.summary];
            });
            pushToast({
              kind: 'summary',
              title: `Innings ${msg.summary.innings} Complete`,
              body: msg.summary.headline,
            });
            return;
          }

          if (msg.type === 'presence' && typeof msg.viewerCount === 'number') {
            setViewerCount(msg.viewerCount);
            return;
          }

          if (msg.type === 'reset') {
            lastSeqRef.current = 0;
            setBalls([]);
            setSummaries([]);
            setLeaderboard(msg.leaderboard || []);
            if (msg.scorecard) {
              setScorecard(msg.scorecard);
              cacheOfflineScorecard(matchId, msg.scorecard);
            }
            pushToast({
              kind: 'info',
              title: 'New Match Started',
              body: 'Demo match has reset for a fresh innings.',
            });
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;
        const attempt = attemptsRef.current++;
        const delay = Math.min(8000, 500 * Math.pow(1.6, attempt));
        setConnection(navigator.onLine ? 'reconnecting' : 'offline');
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };
    };

    const handleOnline = () => {
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
        connect();
      }
    };
    const handleOffline = () => {
      setConnection('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    connect();

    return () => {
      mountedRef.current = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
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
    simulateDropAndCatchUp,
  };
}
