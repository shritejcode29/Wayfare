import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth.ts';

export default function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-card border border-wayfare-mintBorder bg-wayfare-surface p-6 text-center text-sm font-light text-wayfare-textSecondary shadow-sm">
          Checking your session...
        </div>
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
