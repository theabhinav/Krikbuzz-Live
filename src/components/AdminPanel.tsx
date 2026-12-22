import React, { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, Server, Shield, Sparkles } from 'lucide-react';
import { api, ApiError } from '../api';
import type { HealthInfo } from '../types';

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
      <div className="rounded-2xl paper-card border-[#B08D3B]/45 p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-serif-display text-lg font-bold text-[#112240] flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#B08D3B]" aria-hidden="true" />
            Match Director Controls
          </h2>
          <span className="rounded-full bg-[#B08D3B]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#8C6D23]">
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
              className="rounded-xl border border-[#DFD8C8] bg-[#FAF7F0] px-3 py-2.5 text-xs font-semibold text-[#112240] hover:border-[#0B3D2E] hover:bg-[#0B3D2E] hover:text-[#F6F3EC] transition cursor-pointer disabled:opacity-40"
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction(paused ? 'Resume' : 'Pause', { paused: !paused })}
            className="inline-flex items-center gap-2 rounded-full bg-[#0B3D2E] px-4 py-2 text-xs font-semibold text-[#F6F3EC] hover:bg-[#14533F] transition cursor-pointer"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {paused ? 'Resume Feed' : 'Pause Feed'}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => runAction('Reset match', { reset: true })}
            className="inline-flex items-center gap-2 rounded-full border border-[#9E222B]/40 bg-[#9E222B]/8 px-4 py-2 text-xs font-semibold text-[#9E222B] hover:bg-[#9E222B] hover:text-white transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Match
          </button>
        </div>

        {statusMsg && (
          <p role="status" className="mt-3 text-xs font-semibold text-[#0B3D2E]">
            {statusMsg}
          </p>
        )}
      </div>

      {health && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl paper-card p-5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#57534E] flex items-center gap-2 mb-3">
              <Server className="h-3.5 w-3.5 text-[#0B3D2E]" />
              WebSocket Hub
            </h3>
            <dl className="space-y-2 text-xs font-mono-num text-[#334155]">
              <div className="flex justify-between">
                <dt className="text-[#78716C]">Instance</dt>
                <dd className="font-semibold text-[#112240]">{health.instanceId}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#78716C]">Pub/Sub</dt>
                <dd className="font-semibold text-[#0B3D2E] uppercase">{health.pubsub.mode}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#78716C]">Connections</dt>
                <dd className="font-semibold text-[#112240]">{health.ws.totalConnections}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#78716C]">Uptime</dt>
                <dd>{health.uptimeSec}s</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl paper-card p-5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#57534E] flex items-center gap-2 mb-3">
              <Sparkles className="h-3.5 w-3.5 text-[#B08D3B]" />
              Google AI Studio
            </h3>
            <dl className="space-y-2 text-xs text-[#334155]">
              <div className="flex justify-between">
                <dt className="text-[#78716C]">Provider</dt>
                <dd className="font-semibold text-[#112240]">{health.ai.provider}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#78716C]">Model</dt>
                <dd className="font-mono-num font-semibold text-[#B08D3B]">{health.ai.model}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#78716C]">Status</dt>
                <dd className={health.ai.geminiConfigured ? 'text-[#0B3D2E] font-semibold' : 'text-[#78716C]'}>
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
