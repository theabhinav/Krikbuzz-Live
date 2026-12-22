import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api, ApiError, storeAuth } from '../api';
import type { User } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: User) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res =
        mode === 'signup'
          ? await api.signup({ name, email, password })
          : await api.login({ email, password });
      storeAuth(res.token, res.user);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090B14]/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-sm rounded-2xl kb-hero p-6 shadow-2xl">
        <div className="flex items-start justify-between mb-5">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--kb-indigo)]">
              Krikbuzz Account
            </span>
            <h2 id="auth-modal-title" className="text-xl font-extrabold text-[var(--kb-text)] mt-0.5">
              {mode === 'login' ? 'Sign in' : 'Create account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--kb-text-muted)] hover:bg-[var(--kb-surface-soft)] hover:text-[var(--kb-text)] cursor-pointer"
            aria-label="Close sign in dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--kb-surface-soft)] p-1 mb-4">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
              mode === 'login'
                ? 'bg-[var(--kb-surface)] text-[var(--kb-text)] shadow-sm'
                : 'text-[var(--kb-text-muted)] hover:text-[var(--kb-text)]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer ${
              mode === 'signup'
                ? 'bg-[var(--kb-surface)] text-[var(--kb-text)] shadow-sm'
                : 'text-[var(--kb-text-muted)] hover:text-[var(--kb-text)]'
            }`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="block text-[11px] font-semibold text-[var(--kb-text-secondary)] mb-1">
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="w-full rounded-xl border border-[var(--kb-border)] bg-[var(--kb-surface-muted)] px-3.5 py-2.5 text-sm text-[var(--kb-text)] focus:border-[#4F46E5] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-[11px] font-semibold text-[var(--kb-text-secondary)] mb-1">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-xl border border-[var(--kb-border)] bg-[var(--kb-surface-muted)] px-3.5 py-2.5 text-sm text-[var(--kb-text)] focus:border-[#4F46E5] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-[11px] font-semibold text-[var(--kb-text-secondary)] mb-1">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-[var(--kb-border)] bg-[var(--kb-surface-muted)] px-3.5 py-2.5 text-sm text-[var(--kb-text)] focus:border-[#4F46E5] focus:outline-none"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-[#BE123C]/30 bg-[var(--kb-crimson-soft)] px-3 py-2 text-xs font-medium text-[var(--kb-crimson)]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-[#4338CA] dark:bg-[#6366F1] py-2.5 text-xs font-bold text-white hover:bg-[#3730A3] disabled:opacity-50 transition cursor-pointer mt-1"
          >
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <p className="mt-3.5 text-[11px] text-[var(--kb-text-muted)] text-center">
          Public sign-ups receive the <code className="text-[var(--kb-indigo)]">fan</code> role server-side.
        </p>
      </div>
    </div>
  );
};
