import React, { useEffect, useState } from 'react';
import { Shield, Play, Pause, RotateCcw, Zap, Server, Sparkles } from 'lucide-react';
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
      setStatusMsg(`${label} executed successfully.`);
      loadHealth();
    } catch (err) {
      setStatusMsg(err instanceof ApiError ? err.message : 'Admin action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#111827] border border-[#F59E0B]/40 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
            Admin Simulator Controls
          </h2>
          <span className="rounded-full bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#FBBF24]">
            Admin Only
          </span>
        </div>

        <p className="text-xs text-slate-400 mb-3">
          Calls protected <code className="text-slate-200">POST /api/matches/{matchId}/simulate</code>.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
          {[
            { label: 'Dot (0)', outcome: 'dot' },
            { label: 'Four (4)', outcome: 'four' },
            { label: 'Six (6)', outcome: 'six' },
            { label: 'Wicket (W)', outcome: 'wicket' },
            { label: 'Wide', outcome: 'wide' },
            { label: 'No Ball', outcome: 'noball' },
            { label: '+1 Random', count: 1 },
            { label: '+6 Balls', count: 6 },
          ].map((btn) => (
            <button
              key={btn.label}
              type="button"
              disabled={busy}
              onClick={() => runAction(btn.label, { outcome: btn.outcome, count: btn.count })}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#1F2937] bg-white/[0.04] px-3 py-2 text-xs font-semibold text-white hover:border-[#10B981]/60 hover:bg-[#10B981]/10 transition cursor-pointer disabled:opacity-40"
            >
              <Zap className="h-3 w-3 text-[#10B981]" />
              {btn.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction(paused ? 'Resume' : 'Pause', { paused: !paused })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-bold text-[#090D16] hover:bg-[#34D399] transition cursor-pointer"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {paused ? 'Resume Auto-Sim' : 'Pause Auto-Sim'}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => runAction('Reset match', { reset: true })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/15 px-3.5 py-2 text-xs font-bold text-red-200 hover:bg-red-500/25 transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo Match
          </button>
        </div>

        {statusMsg && (
          <p role="status" className="mt-3 text-xs text-[#4edea3]">
            {statusMsg}
          </p>
        )}
      </div>

      {/* Infrastructure & Google AI Studio Status */}
      {health && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-[#111827] border border-[#1F2937] p-4">
            <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2 mb-2">
              <Server className="h-4 w-4 text-[#10B981]" />
              WebSocket Hub & Scaling
            </h3>
            <dl className="space-y-1 text-xs text-slate-300 tabular-nums">
              <div className="flex justify-between">
                <dt className="text-slate-400">Instance ID</dt>
                <dd className="font-semibold text-white">{health.instanceId}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Pub/Sub Mode</dt>
                <dd className="font-semibold text-[#4edea3] uppercase">{health.pubsub.mode}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Live WS Clients</dt>
                <dd className="font-semibold text-white">{health.ws.totalConnections}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Uptime</dt>
                <dd>{health.uptimeSec}s</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl bg-[#111827] border border-[#1F2937] p-4">
            <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2 mb-2">
              <Sparkles className="h-4 w-4 text-[#FBBF24]" />
              Google AI Studio Status
            </h3>
            <dl className="space-y-1 text-xs text-slate-300">
              <div className="flex justify-between">
                <dt className="text-slate-400">Provider</dt>
                <dd className="font-semibold text-white">{health.ai.provider}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Model</dt>
                <dd className="font-semibold text-[#FBBF24]">{health.ai.model}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">GEMINI_API_KEY</dt>
                <dd className={health.ai.geminiConfigured ? 'text-[#4edea3] font-semibold' : 'text-slate-400'}>
                  {health.ai.geminiConfigured ? 'Configured ✓' : 'Not set (using grounded fallback)'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
};
