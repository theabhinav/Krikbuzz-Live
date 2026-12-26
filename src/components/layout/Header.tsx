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
import type { ConnectionState } from '../../hooks/useMatchStream';
import type { ActiveTab, User } from '../../types';
import type { ThemeMode } from '../../hooks/useTheme';

interface HeaderProps {
  viewerCount: number;
  socketCount?: number;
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
  socketCount,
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
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--kb-surface-soft)] border border-[var(--kb-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--kb-text-secondary)] whitespace-nowrap shrink-0">
          <span className="relative flex h-2 w-2 shrink-0">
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
    <header className="sticky top-0 z-40 px-3 sm:px-6 lg:px-8 pt-2.5 sm:pt-3 pb-1">
      <div className="mx-auto max-w-[1280px] h-14 sm:h-[60px] rounded-2xl kb-header-shell px-3.5 sm:px-5 flex items-center justify-between gap-3">
        {/* Left: Brand + Live Pill */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onSelectTab('live')}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer focus:outline-none group"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#6366F1] to-[#4338CA] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_6px_16px_-4px_rgba(67,56,202,0.5)] group-hover:scale-105 transition-transform">
              <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" aria-hidden="true">
                {/* Bold Cricket Bat */}
                <g transform="rotate(38 10 12.2)">
                  <rect x="8.9" y="1.9" width="2.2" height="5.8" rx="1.1" fill="#FFFFFF" />
                  <path
                    d="M7.6 7.4h4.8c.7 0 1.2.5 1.3 1.2l.4 1.3v9a1.8 1.8 0 0 1-1.8 1.8H7.7a1.8 1.8 0 0 1-1.8-1.8v-9l.4-1.3c.1-.7.6-1.2 1.3-1.2Z"
                    fill="#FFFFFF"
                  />
                  <path
                    d="M10 8.2v3.9"
                    stroke="#4338CA"
                    strokeWidth="1.05"
                    strokeLinecap="round"
                  />
                  <path d="M8.8 4.4h2.4" stroke="#4338CA" strokeWidth="0.9" strokeLinecap="round" />
                </g>
                {/* Stitched Golden-Amber Cricket Ball */}
                <circle cx="18.3" cy="17.2" r="3.6" fill="#FBBF24" />
                <path
                  d="M15.9 14.8c1.2 1.1 2.4 2.3 4.7 4.7"
                  stroke="#FFFFFF"
                  strokeWidth="1"
                  strokeLinecap="round"
                  strokeDasharray="1.3 1"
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
            className="hidden sm:inline-flex shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] cursor-pointer"
            title={`${viewerCount} unique viewer${viewerCount === 1 ? '' : 's'}${socketCount && socketCount > viewerCount ? ` • ${socketCount} open tabs` : ''} • Click to test reconnect replay • Node ${instanceId}${replayedCount > 0 ? ` • Replayed ${replayedCount}` : ''}`}
            aria-label={`Connection status ${connection}. Click to test reconnect replay.`}
          >
            {renderLivePill()}
          </button>
        </div>

        {/* Center: Frosted SaaS Sliding Pill Navigation (scrolls smoothly when 8th Admin tab is visible) */}
        <nav
          aria-label="Primary sections"
          className="hidden lg:flex flex-1 min-w-0 max-w-fit items-center gap-0.5 rounded-xl kb-nav-track p-1 overflow-x-auto no-scrollbar scroll-smooth"
        >
          {tabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={selected ? 'page' : undefined}
                onClick={() => onSelectTab(tab.id)}
                className={`relative inline-flex shrink-0 items-center gap-1 rounded-lg px-2 xl:px-2.5 py-1.5 text-[12px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  selected
                    ? 'kb-nav-pill-active'
                    : 'text-[var(--kb-text-muted)] hover:text-[var(--kb-text)] hover:bg-white/40 dark:hover:bg-white/5 border border-transparent'
                }`}
              >
                <span className={selected ? 'opacity-100' : 'opacity-70'}>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Theme Toggle, Audio, Alerts, Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl kb-icon-btn text-[var(--kb-text-secondary)] cursor-pointer"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition cursor-pointer ${
              soundEnabled
                ? 'bg-[var(--kb-indigo-soft)] border-[var(--kb-indigo-border)] text-[var(--kb-indigo)] shadow-[inset_0_1px_0_var(--kb-specular-soft)]'
                : 'kb-icon-btn text-[var(--kb-text-secondary)]'
            }`}
            aria-label={soundEnabled ? 'Mute sound cues' : 'Enable sound cues'}
            title="Audio cues"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleNotifications}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border transition cursor-pointer ${
              notificationsEnabled
                ? 'bg-[var(--kb-gold-soft)] border-[var(--kb-gold-fill)]/45 text-[var(--kb-gold)] shadow-[inset_0_1px_0_var(--kb-specular-soft)]'
                : 'kb-icon-btn text-[var(--kb-text-secondary)]'
            }`}
            aria-label={notificationsEnabled ? 'Disable wicket notifications' : 'Enable wicket notifications'}
            title="Wicket push notifications"
          >
            {notificationsEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
          </button>

          {user ? (
            <div className="flex items-center gap-1.5 ml-0.5">
              <div className="hidden sm:inline-flex items-center gap-2 rounded-xl kb-glass-pill pl-1 pr-2.5 py-0.5 max-w-[116px] xl:max-w-[144px]">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#6366F1] to-[#4338CA] text-[10px] font-bold text-white uppercase shadow-sm">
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
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl kb-icon-btn text-[var(--kb-text-muted)] hover:!text-[var(--kb-crimson)] hover:!border-rose-400/40 hover:!bg-[var(--kb-crimson-soft)] cursor-pointer"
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
              className="ml-0.5 inline-flex items-center rounded-xl kb-btn-primary px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
