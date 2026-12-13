import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { LuxuryLoader } from './components/3d/StudioScene3D';
import AppShell from './components/layout/AppShell';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ServicesBillingPage from './pages/ServicesBillingPage';
import TransactionsPage from './pages/TransactionsPage';
import StaffPayrollPage from './pages/StaffPayrollPage';
import ExpensesProfitPage from './pages/ExpensesProfitPage';
import InventoryCustomersPage from './pages/InventoryCustomersPage';
import ReportsAdminPage from './pages/ReportsAdminPage';
import PublicReceiptPage from './pages/PublicReceiptPage';
import AppointmentsPage from './pages/AppointmentsPage';

function ProtectedRoutes() {
  const { user, loading } = useAuth();
  if (loading) return <LuxuryLoader />;
  if (!user) return <LoginPage />;

  return (
    <CartProvider>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/billing" element={<ServicesBillingPage />} />
          <Route path="/appointments" element={<AppointmentsPage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/staff" element={<StaffPayrollPage />} />
          <Route path="/expenses" element={<ExpensesProfitPage />} />
          <Route path="/inventory" element={<InventoryCustomersPage />} />
          <Route path="/reports" element={<ReportsAdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </CartProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/receipt/:billNo" element={<PublicReceiptPage />} />
          <Route path="/*" element={<ProtectedRoutes />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
