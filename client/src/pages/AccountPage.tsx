import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth.ts';

export default function AccountPage() {
  const { user, logout } = useAuth();

  return (
    <main className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
      <div className="rounded-card border border-wayfare-mintBorder/80 bg-wayfare-surface p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-block rounded-full bg-wayfare-mintLight px-3 py-1 text-xs font-normal text-mode-trainText">
              Protected Account
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-wayfare-text">{user?.name}</h1>
            <p className="text-sm font-light text-wayfare-textSecondary">{user?.email}</p>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="min-h-touch rounded-input border border-wayfare-border bg-wayfare-surface px-4 text-sm font-light text-wayfare-textSecondary transition-colors hover:bg-wayfare-bg"
          >
            Sign out
          </button>
        </div>

        <div className="mt-6 rounded-input border border-wayfare-mintBorder bg-wayfare-mintSoft p-4 text-sm font-light text-mode-trainText">
          Saved places in your account:{' '}
          <strong className="font-medium">{user?.savedPlaces.length ?? 0}</strong>. Saved trips
          &amp; itinerary management are available in My trips.
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/trips"
            className="inline-flex min-h-touch items-center rounded-input border border-wayfare-mintBorder px-5 text-sm font-light text-wayfare-teal"
          >
            My trips
          </Link>
          <Link
            to="/places"
            className="inline-flex min-h-touch items-center rounded-input border border-wayfare-mintBorder px-5 text-sm font-light text-wayfare-teal"
          >
            Saved places
          </Link>
          <Link
            to="/"
            className="inline-flex min-h-touch items-center rounded-input bg-gradient-to-r from-wayfare-teal to-wayfare-greenAccent px-5 text-sm font-light text-white shadow-sm transition-opacity hover:opacity-95"
          >
            Back to trip planner
          </Link>
        </div>
      </div>
    </main>
  );
}
