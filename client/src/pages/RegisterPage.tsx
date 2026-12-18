import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.ts';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await register({ name, email, password });
      navigate('/account', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:py-16">
      <div className="rounded-card border border-wayfare-mintBorder/80 bg-wayfare-surface p-6 shadow-sm sm:p-7">
        <div className="space-y-1.5">
          <span className="inline-block rounded-full bg-wayfare-mintLight px-3 py-1 text-xs font-normal text-mode-trainText">
            Get started
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-wayfare-text">
            Create your Wayfare account
          </h1>
          <p className="text-sm font-light text-wayfare-textSecondary">
            Save multi-leg trips, itineraries, and places along the way.
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-light text-wayfare-textSecondary">Full name</span>
            <input
              type="text"
              required
              minLength={2}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aarav Sharma"
              className="min-h-touch w-full rounded-input border border-wayfare-border bg-wayfare-surface px-3.5 py-2 text-sm text-wayfare-text outline-none transition-colors focus:border-wayfare-greenAccent focus:ring-2 focus:ring-wayfare-mintLight"
            />
          </label>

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
            <span className="text-sm font-light text-wayfare-textSecondary">
              Password (8+ characters)
            </span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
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
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm font-light text-wayfare-textSecondary">
          Already have an account?{' '}
          <Link to="/login" className="font-normal text-wayfare-teal hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
