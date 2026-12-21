import React from 'react';
import {
  Bell,
  BellOff,
  Radio,
  RefreshCw,
  Shield,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  LogOut,
  LogIn,
} from 'lucide-react';
import type { ConnectionState } from '../useMatchStream';
import type { User } from '../types';

interface HeaderProps {
  viewerCount: number;
  connection: ConnectionState;
  replayedCount: number;
  user: User | null;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  instanceId: string;
  onToggleNotifications: () => void;
  onToggleSound: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onSimulateReconnect: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  viewerCount,
  connection,
  replayedCount,
  user,
  notificationsEnabled,
  soundEnabled,
  instanceId,
  onToggleNotifications,
  onToggleSound,
  onOpenAuth,
  onLogout,
  onSimulateReconnect,
}) => {
  const connBadge = () => {
    if (connection === 'live') {
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981]/15 border border-[#10B981]/40 px-2 py-0.5 text-[11px] font-semibold text-[#4edea3]"
          title={`WebSocket live on ${instanceId}${replayedCount > 0 ? ` • Replayed ${replayedCount}` : ''}`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] animate-pulse" />
          LIVE WS
        </span>
      );
    }
    if (connection === 'replaying') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/40 px-2 py-0.5 text-[11px] font-semibold text-[#FBBF24]">
          <RefreshCw className="h-3 w-3 animate-spin" />
          CATCHING UP
        </span>
      );
    }
    if (connection === 'offline') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 border border-red-500/40 px-2 py-0.5 text-[11px] font-semibold text-red-300">
          <WifiOff className="h-3 w-3" />
          OFFLINE
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 border border-slate-700 px-2 py-0.5 text-[11px] font-semibold text-slate-300">
        <RefreshCw className="h-3 w-3 animate-spin" />
        SYNCING
      </span>
    );
  };

  return (
    <header className="sticky top-0 z-40 glass-bar border-b border-[#1F2937]">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-2 px-3 sm:px-5 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40">
            <Radio className="h-4 w-4 text-[#EF4444]" aria-hidden="true" />
          </div>
          <div className="flex flex-col leading-none">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white">
                Krikbuzz
              </span>
              <span className="rounded bg-[#EF4444] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                Live
              </span>
            </div>
            <span className="hidden sm:inline text-[10px] text-slate-400 tracking-wide">
              AI MATCH CENTRE • {instanceId.toUpperCase()}
            </span>
          </div>
        </div>

        {/* Live Telemetry & Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onSimulateReconnect}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] rounded-full cursor-pointer"
            title="Click to test live reconnect replay (?since=seq)"
            aria-label={`Connection status ${connection}. Click to test reconnect replay.`}
          >
            {connBadge()}
          </button>

          <span
            className="hidden md:inline-flex items-center gap-1 rounded-full bg-white/[0.04] border border-[#1F2937] px-2.5 py-1 text-xs font-medium text-slate-300 tabular-nums"
            aria-label={`${viewerCount} fans watching live`}
          >
            <Users className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
            {viewerCount}
          </span>

          <button
            type="button"
            onClick={onToggleSound}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1F2937] bg-white/[0.03] text-slate-300 hover:bg-white/[0.07] hover:text-white transition cursor-pointer"
            aria-label={soundEnabled ? 'Mute sound cues' : 'Enable wicket sound cues'}
            title={soundEnabled ? 'Sound cues on' : 'Sound cues off'}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4 text-[#10B981]" /> : <VolumeX className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleNotifications}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1F2937] bg-white/[0.03] text-slate-300 hover:bg-white/[0.07] hover:text-white transition cursor-pointer"
            aria-label={notificationsEnabled ? 'Disable wicket notifications' : 'Enable wicket push notifications'}
            title={notificationsEnabled ? 'Wicket alerts on' : 'Enable wicket push alerts'}
          >
            {notificationsEnabled ? (
              <Bell className="h-4 w-4 text-[#F59E0B]" />
            ) : (
              <BellOff className="h-4 w-4" />
            )}
          </button>

          {user ? (
            <div className="flex items-center gap-1.5">
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-white/[0.05] border border-[#1F2937] px-2.5 py-1 text-xs font-medium text-slate-200 max-w-[130px] truncate">
                {user.role === 'admin' && (
                  <Shield className="h-3 w-3 shrink-0 text-[#F59E0B]" aria-label="Admin" />
                )}
                <span className="truncate">{user.name}</span>
              </span>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1F2937] bg-white/[0.03] text-slate-300 hover:bg-red-500/15 hover:text-red-300 hover:border-red-500/40 transition cursor-pointer"
                aria-label="Log out"
                title="Log out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-bold text-[#090D16] hover:bg-[#34D399] transition cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
