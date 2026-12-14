import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { Layout } from './Layout.jsx';
import { LandingPage } from './pages/Landing.jsx';
import { LoginPage } from './pages/Login.jsx';
import { RegisterPage } from './pages/Register.jsx';
import { SecurityPage } from './pages/Security.jsx';
import { KycPage } from './pages/Kyc.jsx';
import { DashboardPage } from './pages/Dashboard.jsx';
import { MarketPage } from './pages/Market.jsx';
import { PortfolioPage } from './pages/Portfolio.jsx';
import { DepositPage } from './pages/Deposit.jsx';
import { AlertsPage } from './pages/Alerts.jsx';
import { AdminPage } from './pages/Admin.jsx';
import { Skeleton } from './ui.jsx';

function Private({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="p-8"><Skeleton className="h-40 w-full" /></div>;
  if (!user) return <Navigate to="/accueil" replace state={{ from: location.pathname }} />;
  return children;
}

function Guest({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8"><Skeleton className="h-40 w-full" /></div>;
  if (user) return <Navigate to="/" replace />;
  return children;
}

export function App() {
  return (
    <Routes>
      <Route path="/accueil" element={<Guest><LandingPage /></Guest>} />
      <Route path="/connexion" element={<Guest><LoginPage /></Guest>} />
      <Route path="/inscription" element={<Guest><RegisterPage /></Guest>} />
      <Route element={<Private><Layout /></Private>}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/marche" element={<MarketPage />} />
        <Route path="/portefeuille" element={<PortfolioPage />} />
        <Route path="/depot" element={<DepositPage />} />
        <Route path="/alertes" element={<AlertsPage />} />
        <Route path="/securite" element={<SecurityPage />} />
        <Route path="/kyc" element={<KycPage />} />
        <Route path="/admin" element={<AdminPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
