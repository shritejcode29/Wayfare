import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.ts';

export default function Header() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();

  const handleBudgetClick = () => {
    navigate('/');
    window.setTimeout(() => {
      const budgetEl = document.getElementById('wayfare-budget-input');
      if (budgetEl) {
        budgetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        budgetEl.focus();
      }
    }, 50);
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex min-h-touch items-center rounded-input px-3 text-sm transition-colors ${
      isActive
        ? 'bg-wayfare-mintSoft font-normal text-wayfare-teal'
        : 'font-light text-wayfare-textSecondary hover:bg-wayfare-mintSoft/60 hover:text-wayfare-text'
    }`;

  return (
    <header className="border-b border-wayfare-mintBorder/70 bg-wayfare-surface/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link to="/" aria-label="Wayfare home" className="flex min-h-touch items-center gap-4">
          <img
            src="/wayfare-mark.png"
            alt=""
            aria-hidden="true"
            className="h-11 w-11 shrink-0 object-contain"
          />
          <span className="font-cabin text-2xl font-bold tracking-tight text-wayfare-greenAccent">
            Wayfare
          </span>
        </Link>

        <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-1 sm:gap-2">
          <NavLink to="/" end className={navLinkClass}>
            Plan a trip
          </NavLink>
          <NavLink to="/trips" className={navLinkClass}>
            My trips
          </NavLink>
          <NavLink to="/places" className={navLinkClass}>
            Saved places
          </NavLink>
          <button
            type="button"
            onClick={handleBudgetClick}
            className="inline-flex min-h-touch items-center rounded-input px-3 text-sm font-light text-wayfare-textSecondary transition-colors hover:bg-wayfare-mintSoft/60 hover:text-wayfare-text"
          >
            Budget
          </button>
        </nav>

        <div className="flex items-center gap-2">
          {!loading && user ? (
            <>
              <Link
                to="/account"
                className="inline-flex min-h-touch items-center rounded-input border border-wayfare-mintBorder bg-wayfare-mintSoft px-3.5 text-sm font-normal text-mode-trainText transition-colors hover:bg-wayfare-mintLight"
              >
                {user.name}
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex min-h-touch items-center rounded-input border border-wayfare-border bg-wayfare-surface px-3.5 text-sm font-light text-wayfare-textSecondary transition-colors hover:bg-wayfare-bg"
              >
                Sign out
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="inline-flex min-h-touch items-center rounded-input bg-wayfare-teal px-4 text-sm font-normal text-white shadow-sm transition-opacity hover:opacity-95"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
