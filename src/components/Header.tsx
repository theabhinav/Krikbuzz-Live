import React from 'react';
import {
  Bell,
  BellOff,
  LogOut,
  RefreshCw,
  Shield,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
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
  const renderStatus = () => {
    if (connection === 'live') {
      return (
        <span className="inline-flex items-center gap-2 rounded-full bg-[#0B3D2E]/[0.06] border border-[#0B3D2E]/20 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#0B3D2E]">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full rounded-full bg-[#9E222B] opacity-65 animate-ping" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#9E222B]" />
          </span>
          Live Broadcast
        </span>
      );
    }
    if (connection === 'replaying') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B08D3B]/12 border border-[#B08D3B]/35 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8C6D23]">
          <RefreshCw className="h-3 w-3 animate-spin" />
          Catching Up
        </span>
      );
    }
    if (connection === 'offline') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#9E222B]/10 border border-[#9E222B]/30 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9E222B]">
          <WifiOff className="h-3 w-3" />
          Offline
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#112240]/5 border border-[#112240]/15 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#57534E]">
        <RefreshCw className="h-3 w-3 animate-spin" />
        Connecting
      </span>
    );
  };

  return (
    <header className="sticky top-0 z-40 editorial-header">
      <div className="h-[2px] w-full brass-rule opacity-75" />
      <div className="mx-auto max-w-[1300px] h-16 px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-4">
        {/* Heritage Masthead */}
        <div className="flex items-center gap-3 min-w-0">
          {/* Custom Cricket Ball Emblem */}
          <span
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0B3D2E] border border-[#B08D3B]/60 shadow-sm"
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
              <circle cx="12" cy="12" r="8" fill="#9E222B" />
              <path
                d="M7 7.5C9.5 10 14.5 14 17 16.5"
                stroke="#F6F3EC"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeDasharray="1.8 1.8"
              />
              <path
                d="M6.2 9.2C8.7 11.7 12.7 15.3 15.2 17.8"
                stroke="#F6F3EC"
                strokeWidth="0.9"
                strokeOpacity="0.85"
                strokeLinecap="round"
                strokeDasharray="1.8 1.8"
              />
            </svg>
          </span>

          <div className="flex flex-col leading-none">
            <span className="font-serif-display text-lg sm:text-xl font-bold tracking-[0.04em] text-[#0B3D2E]">
              Krikbuzz
            </span>
            <span className="hidden sm:inline font-serif-editorial italic text-[12px] text-[#78716C] tracking-wide mt-0.5">
              The Live Cricket Match Centre
            </span>
          </div>
        </div>

        {/* Right Utility Controls */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={onSimulateReconnect}
            className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3D2E] cursor-pointer"
            title={`Test reconnect replay (?since=seq) • Node ${instanceId}${replayedCount > 0 ? ` • Replayed ${replayedCount}` : ''}`}
            aria-label={`Connection status ${connection}. Click to test reconnect replay.`}
          >
            {renderStatus()}
          </button>

          <span
            className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E4DED0] px-2.5 py-1 font-mono-num text-[11px] font-medium text-[#112240]"
            aria-label={`${viewerCount} watching live`}
            title="Unique viewers online"
          >
            <Users className="h-3.5 w-3.5 text-[#0B3D2E]" aria-hidden="true" />
            {viewerCount}
          </span>

          <button
            type="button"
            onClick={onToggleSound}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition cursor-pointer ${
              soundEnabled
                ? 'bg-[#0B3D2E] border-[#0B3D2E] text-[#F6F3EC]'
                : 'bg-white border-[#DFD8C8] text-[#57534E] hover:border-[#0B3D2E] hover:text-[#0B3D2E]'
            }`}
            aria-label={soundEnabled ? 'Mute sound cues' : 'Enable wicket sound cues'}
            title="Audio cues"
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onToggleNotifications}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition cursor-pointer ${
              notificationsEnabled
                ? 'bg-[#B08D3B] border-[#9C7A2D] text-white'
                : 'bg-white border-[#DFD8C8] text-[#57534E] hover:border-[#0B3D2E] hover:text-[#0B3D2E]'
            }`}
            aria-label={notificationsEnabled ? 'Disable wicket notifications' : 'Enable wicket push notifications'}
            title="Wicket push notifications"
          >
            {notificationsEnabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
          </button>

          {user ? (
            <div className="flex items-center gap-2 ml-1">
              <div className="hidden sm:inline-flex items-center gap-2 rounded-full bg-white border border-[#DFD8C8] pl-1 pr-3 py-0.5 max-w-[155px]">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0B3D2E] text-[10px] font-semibold text-[#F6F3EC] uppercase">
                  {user.name.slice(0, 1)}
                </span>
                <span className="truncate text-xs font-medium text-[#112240]">{user.name}</span>
                {user.role === 'admin' && (
                  <Shield className="h-3 w-3 shrink-0 text-[#B08D3B]" aria-label="Admin" />
                )}
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DFD8C8] bg-white text-[#57534E] hover:text-[#9E222B] hover:border-[#9E222B]/50 transition cursor-pointer"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="ml-1 inline-flex items-center rounded-full bg-[#0B3D2E] px-4 py-1.5 text-[11px] font-semibold tracking-[0.06em] uppercase text-[#F6F3EC] hover:bg-[#14533F] transition shadow-sm cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
