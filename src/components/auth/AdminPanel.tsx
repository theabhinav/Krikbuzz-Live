import React, { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, Server, Shield, Sparkles } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import type { HealthInfo } from '../../types';

interface AdminPanelProps {
  matchId: string;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ matchId }) => {
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadHealth = () => {
    api.health().then(setHealth).catch(() => {});
  };

  useEffect(() => {
    loadHealth();
    const t = window.setInterval(loadHealth, 5000);
    return () => window.clearInterval(t);
  }, []);

  const runAction = async (
    label: string,
    payload: { outcome?: string; count?: number; reset?: boolean; paused?: boolean }
  ) => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await api.simulate(matchId, payload);
      if (typeof res.paused === 'boolean') setPaused(res.paused);
      setStatusMsg(`${label} executed.`);
      loadHealth();
    } catch (err) {
      setStatusMsg(err instanceof ApiError ? err.message : 'Admin action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl kb-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-[var(--kb-text)] flex items-center gap-2">
            <Shield className="h-4 w-4 text-[var(--kb-indigo)]" aria-hidden="true" />
            Match Director Controls
          </h2>
          <span className="rounded-full kb-pill-indigo px-2.5 py-0.5 text-[10px] font-bold uppercase">
            Admin Only
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
          {[
            { label: 'Dot Ball', outcome: 'dot' },
            { label: 'Four', outcome: 'four' },
            { label: 'Six', outcome: 'six' },
            { label: 'Wicket', outcome: 'wicket' },
            { label: 'Wide', outcome: 'wide' },
            { label: 'No Ball', outcome: 'noball' },
            { label: '+1 Delivery', count: 1 },
            { label: '+6 Deliveries', count: 6 },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              disabled={busy}
              onClick={() => runAction(btn.label, { outcome: btn.outcome, count: btn.count })}
              className="rounded-xl border border-[var(--kb-border)] bg-[var(--kb-surface-muted)] px-3 py-2.5 text-xs font-semibold text-[var(--kb-text)] hover:border-[#4F46E5] hover:bg-[var(--kb-indigo-soft)] hover:text-[var(--kb-indigo)] transition cursor-pointer disabled:opacity-40"
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction(paused ? 'Resume' : 'Pause', { paused: !paused })}
            className="inline-flex items-center gap-2 rounded-xl bg-[#4338CA] dark:bg-[#6366F1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3730A3] transition cursor-pointer"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {paused ? 'Resume Feed' : 'Pause Feed'}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => runAction('Reset match', { reset: true })}
            className="inline-flex items-center gap-2 rounded-xl border border-[#BE123C]/35 bg-[var(--kb-crimson-soft)] px-4 py-2 text-xs font-semibold text-[var(--kb-crimson)] hover:bg-[#BE123C] hover:text-white transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Match
          </button>
        </div>

        {statusMsg && (
          <p role="status" className="mt-3 text-xs font-semibold text-[var(--kb-emerald)]">
            {statusMsg}
          </p>
        )}
      </div>

      {health && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl kb-card p-5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--kb-text-muted)] flex items-center gap-2 mb-3">
              <Server className="h-3.5 w-3.5 text-[var(--kb-indigo)]" />
              WebSocket Hub
            </h3>
            <dl className="space-y-2 text-xs font-mono-num text-[var(--kb-text-secondary)]">
              <div className="flex justify-between">
                <dt className="text-[var(--kb-text-muted)]">Instance</dt>
                <dd className="font-bold text-[var(--kb-text)]">{health.instanceId}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--kb-text-muted)]">Pub/Sub</dt>
                <dd className="font-bold text-[var(--kb-emerald)] uppercase">{health.pubsub.mode}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--kb-text-muted)]">Connections</dt>
                <dd className="font-bold text-[var(--kb-text)]">{health.ws.totalConnections}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--kb-text-muted)]">Uptime</dt>
                <dd>{health.uptimeSec}s</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl kb-card p-5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--kb-text-muted)] flex items-center gap-2 mb-3">
              <Sparkles className="h-3.5 w-3.5 text-[var(--kb-gold)]" />
              Google AI Studio
            </h3>
            <dl className="space-y-2 text-xs text-[var(--kb-text-secondary)]">
              <div className="flex justify-between">
                <dt className="text-[var(--kb-text-muted)]">Provider</dt>
                <dd className="font-bold text-[var(--kb-text)]">{health.ai.provider}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--kb-text-muted)]">Model</dt>
                <dd className="font-mono-num font-bold text-[var(--kb-indigo)]">{health.ai.model}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--kb-text-muted)]">Status</dt>
                <dd className={health.ai.geminiConfigured ? 'text-[var(--kb-emerald)] font-bold' : 'text-[var(--kb-text-muted)]'}>
                  {health.ai.geminiConfigured ? 'Active' : 'Grounded fallback'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
};
