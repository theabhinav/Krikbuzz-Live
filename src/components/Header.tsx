import React from 'react';
import {
  Bell,
  BellOff,
  LogOut,
  Moon,
  RefreshCw,
  Shield,
  Sun,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import type { ConnectionState } from '../useMatchStream';
import type { ActiveTab, User } from '../types';
import type { ThemeMode } from '../useTheme';

interface HeaderProps {
  viewerCount: number;
  connection: ConnectionState;
  replayedCount: number;
  user: User | null;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  instanceId: string;
  theme: ThemeMode;
  activeTab: ActiveTab;
  tabs: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }>;
  onSelectTab: (tab: ActiveTab) => void;
  onToggleTheme: () => void;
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
  theme,
  activeTab,
  tabs,
  onSelectTab,
  onToggleTheme,
  onToggleNotifications,
  onToggleSound,
  onOpenAuth,
  onLogout,
  onSimulateReconnect,
}) => {
  const renderLivePill = () => {
    if (connection === 'live') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--kb-surface-soft)] border border-[var(--kb-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--kb-text-secondary)]">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full rounded-full bg-[#4F46E5] dark:bg-[#818CF8] opacity-65 animate-ping" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#4F46E5] dark:bg-[#818CF8]" />
          </span>
          <span className="text-[var(--kb-indigo)] font-bold tracking-wide text-[10px]">LIVE</span>
          <span className="text-[var(--kb-border-strong)]">•</span>
          <span className="font-mono-num text-[11px] text-[var(--kb-text-secondary)]">
            {viewerCount} watching
          </span>
        </span>
      );
    }
    if (connection === 'replaying') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--kb-gold-soft)] border border-[var(--kb-gold-fill)]/40 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--kb-gold)]">
          <RefreshCw className="h-3 w-3 animate-spin" />
          Syncing
        </span>
      );
    }
    if (connection === 'offline') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--kb-crimson-soft)] border border-[#BE123C]/30 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--kb-crimson)]">
          <WifiOff className="h-3 w-3" />
          Offline
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--kb-surface-soft)] border border-[var(--kb-border)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--kb-text-muted)]">
        <RefreshCw className="h-3 w-3 animate-spin" />
        Connecting
      </span>
    );
  };

  return (
    <header className="sticky top-0 z-40 kb-header">
      <div className="mx-auto max-w-[1280px] h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
        {/* Left: Brand + Live Pill */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onSelectTab('live')}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer focus:outline-none"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#4338CA] dark:bg-[#6366F1] text-white shadow-sm">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
                {/* Angled Cricket Bat */}
                <g transform="rotate(38 10.2 12.2)">
                  <rect x="9.3" y="2.3" width="1.8" height="5.6" rx="0.9" fill="currentColor" />
                  <path
                    d="M8.6 7.5h3.2c.6 0 1 .4 1.1 1l.4 1.1v8.7a1.5 1.5 0 0 1-1.5 1.5H8.6a1.5 1.5 0 0 1-1.5-1.5V9.6l.4-1.1c.1-.6.5-1 1.1-1Z"
                    fill="currentColor"
                  />
                  <path
                    d="M10.2 8.2v3.6"
                    className="stroke-[#4338CA] dark:stroke-[#6366F1]"
                    strokeWidth="0.9"
                    strokeLinecap="round"
                  />
                </g>
                {/* Stitched Cricket Ball */}
                <circle cx="18.2" cy="17.2" r="3.4" fill="currentColor" />
                <path
                  d="M16 14.9c1.1 1 2.2 2.1 4.4 4.5"
                  className="stroke-[#4338CA] dark:stroke-[#6366F1]"
                  strokeWidth="0.95"
                  strokeLinecap="round"
                  strokeDasharray="1.2 1"
                />
              </svg>
            </span>
            <span className="text-[17px] font-extrabold tracking-tight text-[var(--kb-text)]">
              Krikbuzz
            </span>
          </button>

          <button
            type="button"
            onClick={onSimulateReconnect}
            className="hidden sm:inline-flex rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] cursor-pointer"
            title={`Test reconnect replay (?since=seq) • Node ${instanceId}${replayedCount > 0 ? ` • Replayed ${replayedCount}` : ''}`}
            aria-label={`Connection status ${connection}. Click to test reconnect replay.`}
          >
            {renderLivePill()}
          </button>
        </div>

        {/* Center: Clean Desktop Tabs */}
        <nav
          aria-label="Primary sections"
          className="hidden lg:flex items-center gap-6 h-full"
        >
          {tabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={selected ? 'page' : undefined}
                onClick={() => onSelectTab(tab.id)}
                className={`relative h-full inline-flex items-center text-[13px] font-semibold transition cursor-pointer ${
                  selected
                    ? 'text-[var(--kb-indigo)]'
                    : 'text-[var(--kb-text-muted)] hover:text-[var(--kb-text)]'
                }`}
              >
                <span>{tab.label}</span>
                {selected && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[var(--kb-indigo-bright)]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Theme Toggle, Audio, Alerts, Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text-secondary)] hover:border-[var(--kb-indigo-border)] hover:text-[var(--kb-indigo)] transition cursor-pointer"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
              soundEnabled
                ? 'bg-[var(--kb-indigo-soft)] border-[var(--kb-indigo-border)] text-[var(--kb-indigo)]'
                : 'bg-[var(--kb-surface)] border-[var(--kb-border)] text-[var(--kb-text-secondary)] hover:border-[var(--kb-indigo-border)] hover:text-[var(--kb-indigo)]'
            }`}
            aria-label={soundEnabled ? 'Mute sound cues' : 'Enable sound cues'}
            title="Audio cues"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleNotifications}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
              notificationsEnabled
                ? 'bg-[var(--kb-gold-soft)] border-[var(--kb-gold-fill)]/50 text-[var(--kb-gold)]'
                : 'bg-[var(--kb-surface)] border-[var(--kb-border)] text-[var(--kb-text-secondary)] hover:border-[var(--kb-indigo-border)] hover:text-[var(--kb-indigo)]'
            }`}
            aria-label={notificationsEnabled ? 'Disable wicket notifications' : 'Enable wicket notifications'}
            title="Wicket push notifications"
          >
            {notificationsEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
          </button>

          {user ? (
            <div className="flex items-center gap-1.5 ml-0.5">
              <div className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-[var(--kb-surface)] border border-[var(--kb-border)] pl-1 pr-2.5 py-0.5 max-w-[140px]">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#4338CA] dark:bg-[#6366F1] text-[10px] font-bold text-white uppercase">
                  {user.name.slice(0, 1)}
                </span>
                <span className="truncate text-xs font-semibold text-[var(--kb-text)]">
                  {user.name}
                </span>
                {user.role === 'admin' && (
                  <Shield className="h-3 w-3 shrink-0 text-[var(--kb-gold)]" aria-label="Admin" />
                )}
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text-muted)] hover:text-[var(--kb-crimson)] hover:border-[#BE123C]/40 transition cursor-pointer"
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
              className="ml-0.5 inline-flex items-center rounded-lg bg-[#4338CA] hover:bg-[#3730A3] dark:bg-[#6366F1] dark:hover:bg-[#818CF8] px-3.5 py-1.5 text-xs font-semibold text-white transition shadow-sm cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
