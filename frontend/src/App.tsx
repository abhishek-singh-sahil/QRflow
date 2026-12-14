import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { DashboardLayout } from './layouts/DashboardLayout';
import { SkeletonDashboard } from './components/ui';
import PublicWhatsAppPage from './pages/PublicWhatsAppPage';
import PublicRoomAssistantPage from './pages/PublicRoomAssistantPage';
import type { ModuleKey } from './types';

const MotelMenuPage = lazy(() => import('./pages/MotelMenuPage'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage'));
const TermsOfServicePage = lazy(() => import('./pages/TermsOfServicePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const LocationsPage = lazy(() => import('./pages/LocationsPage'));
const IntegrationsPage = lazy(() => import('./pages/IntegrationsPage'));
const WhatsAppManagementPage = lazy(() => import('./pages/WhatsAppManagementPage'));
const OffersPage = lazy(() => import('./pages/OffersPage'));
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
              {/* Guest-Facing Public Routes */}
              <Route path="/wa/:slug" element={<PublicWhatsAppPage />} />
              <Route path="/room/:token" element={<PublicRoomAssistantPage />} />
              <Route path="/r/:token" element={<PublicRoomAssistantPage />} />
              <Route path="/motelmenu" element={<MotelMenuPage />} />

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

              {/* Authenticated Hotel Management Dashboard */}
              <Route
                element={
                  <ProtectedRoute>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route
                  path="/locations"
                  element={
                    <ModuleRoute module="room_query">
                      <LocationsPage />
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
                <Route path="/logs" element={<Navigate to="/dashboard" replace />} />
                <Route path="/api-dashboard" element={<Navigate to="/dashboard" replace />} />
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
