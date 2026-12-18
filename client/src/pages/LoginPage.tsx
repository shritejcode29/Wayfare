import { type FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.ts';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await login({ email, password });
      navigate(fromPath, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:py-16">
      <div className="rounded-card border border-wayfare-mintBorder/80 bg-wayfare-surface p-6 shadow-sm sm:p-7">
        <div className="space-y-1.5">
          <span className="inline-block rounded-full bg-wayfare-mintLight px-3 py-1 text-xs font-normal text-mode-trainText">
            Welcome back
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-wayfare-text">
            Sign in to Wayfare
          </h1>
          <p className="text-sm font-light text-wayfare-textSecondary">
            Access your saved trips and favourite stops.
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-light text-wayfare-textSecondary">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="min-h-touch w-full rounded-input border border-wayfare-border bg-wayfare-surface px-3.5 py-2 text-sm text-wayfare-text outline-none transition-colors focus:border-wayfare-greenAccent focus:ring-2 focus:ring-wayfare-mintLight"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-light text-wayfare-textSecondary">Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="min-h-touch w-full rounded-input border border-wayfare-border bg-wayfare-surface px-3.5 py-2 text-sm text-wayfare-text outline-none transition-colors focus:border-wayfare-greenAccent focus:ring-2 focus:ring-wayfare-mintLight"
            />
          </label>

          {error && (
            <div className="rounded-input border border-wayfare-amberBg bg-wayfare-amberBg/60 px-3.5 py-2.5 text-sm text-wayfare-amberText">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-touch w-full rounded-input bg-gradient-to-r from-wayfare-teal to-wayfare-greenAccent px-5 py-2.5 text-sm font-light tracking-wide text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm font-light text-wayfare-textSecondary">
          New to Wayfare?{' '}
          <Link to="/register" className="font-normal text-wayfare-teal hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </main>
  );
}
