import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Header from './components/Header.tsx';
import ProtectedRoute from './components/ProtectedRoute.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import AccountPage from './pages/AccountPage.tsx';
import HomePage from './pages/HomePage.tsx';
import LoginPage from './pages/LoginPage.tsx';
import RegisterPage from './pages/RegisterPage.tsx';
import MyTripsPage from './pages/MyTripsPage.tsx';
import SavedPlacesPage from './pages/SavedPlacesPage.tsx';
import SharedTripPage from './pages/SharedTripPage.tsx';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="min-h-screen bg-gradient-to-b from-wayfare-mintSoft via-wayfare-bg to-wayfare-surface text-wayfare-text">
          <Header />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/trips/share/:shareToken" element={<SharedTripPage />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/account" element={<AccountPage />} />
              <Route path="/trips" element={<MyTripsPage />} />
              <Route path="/places" element={<SavedPlacesPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
