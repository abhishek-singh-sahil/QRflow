import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { DashboardLayout } from './layouts/DashboardLayout';
import { SkeletonDashboard } from './components/ui';
import PublicFormPage from './pages/PublicFormPage';
import PublicPaymentPage from './pages/PublicPaymentPage';
import PublicWhatsAppPage from './pages/PublicWhatsAppPage';
import type { ModuleKey } from './types';

// Lazy-load admin & auth bundles so PublicFormPage stays lightweight on mobile networks
const LandingPage = lazy(() => import('./pages/LandingPage'));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage'));
const TermsOfServicePage = lazy(() => import('./pages/TermsOfServicePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const FormsListPage = lazy(() => import('./pages/FormsListPage'));
const FormBuilderPage = lazy(() => import('./pages/FormBuilderPage'));
const QrStudioPage = lazy(() => import('./pages/QrStudioPage'));
const LocationsPage = lazy(() => import('./pages/LocationsPage'));
const SubmissionsPage = lazy(() => import('./pages/SubmissionsPage'));
const IntegrationsPage = lazy(() => import('./pages/IntegrationsPage'));
const PaymentManagementPage = lazy(() => import('./pages/PaymentManagementPage'));
const WhatsAppManagementPage = lazy(() => import('./pages/WhatsAppManagementPage'));
const OffersPage = lazy(() => import('./pages/OffersPage'));
const ReceptionLogsPage = lazy(() => import('./pages/ReceptionLogsPage'));
const ExternalApiDashboardPage = lazy(() => import('./pages/ExternalApiDashboardPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function PageFallback() {
  return (
    <div className="min-h-screen bg-[#F7F3EC] p-6 sm:p-10 max-w-7xl mx-auto">
      <SkeletonDashboard />
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <PageFallback />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function ModuleRoute({
  module,
  children,
}: {
  module: ModuleKey;
  children: React.ReactNode;
}) {
  const { hasModuleAccess, loading } = useAuth();
  if (loading) {
    return <SkeletonDashboard />;
  }
  if (!hasModuleAccess(module)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <SkeletonDashboard />;
  }
  if (!user?.isPlatformAdmin) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              {/* Customer-Facing Public Routes */}
              <Route path="/f/:publicId" element={<PublicFormPage />} />
              <Route path="/pay/:slug" element={<PublicPaymentPage />} />
              <Route path="/wa/:slug" element={<PublicWhatsAppPage />} />

              {/* Public Marketing, Legal & Auth Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/privacy" element={<PrivacyPolicyPage />} />
              <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
              <Route path="/terms" element={<TermsOfServicePage />} />
              <Route path="/terms-of-service" element={<TermsOfServicePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />

              {/* Authenticated Property Dashboard */}
              <Route
                element={
                  <ProtectedRoute>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route
                  path="/forms"
                  element={
                    <ModuleRoute module="form">
                      <FormsListPage />
                    </ModuleRoute>
                  }
                />
                <Route
                  path="/forms/:id/builder"
                  element={
                    <ModuleRoute module="form">
                      <FormBuilderPage />
                    </ModuleRoute>
                  }
                />
                <Route
                  path="/forms/:id/qr"
                  element={
                    <ModuleRoute module="form">
                      <QrStudioPage />
                    </ModuleRoute>
                  }
                />
                <Route
                  path="/locations"
                  element={
                    <ModuleRoute module="form">
                      <LocationsPage />
                    </ModuleRoute>
                  }
                />
                <Route
                  path="/submissions"
                  element={
                    <ModuleRoute module="form">
                      <SubmissionsPage />
                    </ModuleRoute>
                  }
                />
                <Route
                  path="/payments"
                  element={
                    <ModuleRoute module="payment">
                      <PaymentManagementPage />
                    </ModuleRoute>
                  }
                />
                <Route
                  path="/whatsapp"
                  element={
                    <ModuleRoute module="whatsapp">
                      <WhatsAppManagementPage />
                    </ModuleRoute>
                  }
                />
                <Route
                  path="/offers"
                  element={
                    <ModuleRoute module="whatsapp">
                      <OffersPage />
                    </ModuleRoute>
                  }
                />
                <Route
                  path="/logs"
                  element={
                    <ModuleRoute module="whatsapp">
                      <ReceptionLogsPage />
                    </ModuleRoute>
                  }
                />
                <Route
                  path="/api-dashboard"
                  element={
                    <ModuleRoute module="whatsapp">
                      <ExternalApiDashboardPage />
                    </ModuleRoute>
                  }
                />
                <Route path="/integrations" element={<IntegrationsPage />} />
                <Route
                  path="/admin"
                  element={
                    <AdminRoute>
                      <AdminPage />
                    </AdminRoute>
                  }
                />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
