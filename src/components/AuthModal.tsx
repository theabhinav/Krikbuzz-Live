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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B3D2E]/35 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-sm rounded-3xl paper-hero p-6 sm:p-7 shadow-2xl">
        <div className="flex items-start justify-between mb-5">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#B08D3B]">
              Krikbuzz Members
            </span>
            <h2 id="auth-modal-title" className="font-serif-display text-2xl font-bold text-[#112240] mt-0.5">
              {mode === 'login' ? 'Welcome back' : 'Join the Pavilion'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#78716C] hover:bg-[#F6F3EC] hover:text-[#112240] cursor-pointer"
            aria-label="Close sign in dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-6 border-b border-[#E4DED0] mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`pb-2.5 text-xs font-semibold border-b-2 transition cursor-pointer ${
              mode === 'login'
                ? 'border-[#0B3D2E] text-[#0B3D2E]'
                : 'border-transparent text-[#78716C] hover:text-[#112240]'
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
            className={`pb-2.5 text-xs font-semibold border-b-2 transition cursor-pointer ${
              mode === 'signup'
                ? 'border-[#0B3D2E] text-[#0B3D2E]'
                : 'border-transparent text-[#78716C] hover:text-[#112240]'
            }`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#57534E] mb-1.5">
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="w-full rounded-xl border border-[#DFD8C8] bg-[#FAF7F0] px-3.5 py-2.5 text-sm text-[#112240] focus:border-[#0B3D2E] focus:bg-white focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#57534E] mb-1.5">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-xl border border-[#DFD8C8] bg-[#FAF7F0] px-3.5 py-2.5 text-sm text-[#112240] focus:border-[#0B3D2E] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#57534E] mb-1.5">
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
              className="w-full rounded-xl border border-[#DFD8C8] bg-[#FAF7F0] px-3.5 py-2.5 text-sm text-[#112240] focus:border-[#0B3D2E] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-[#9E222B]/30 bg-[#9E222B]/8 px-3 py-2 text-xs font-medium text-[#9E222B]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-[#0B3D2E] py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-[#F6F3EC] hover:bg-[#14533F] disabled:opacity-50 transition cursor-pointer mt-1"
          >
            {busy ? 'Please wait…' : mode === 'login' ? 'Enter Match Centre' : 'Create Account'}
          </button>
        </form>

        <p className="mt-4 text-[11px] text-[#78716C] text-center">
          New registrations receive the <code className="text-[#0B3D2E]">fan</code> role server-side.
        </p>
      </div>
    </div>
  );
};
