import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { DashboardLayout } from './layouts/DashboardLayout';
import PublicFormPage from './pages/PublicFormPage';
import PublicPaymentPage from './pages/PublicPaymentPage';
import PublicWhatsAppPage from './pages/PublicWhatsAppPage';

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

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F3EC] flex items-center justify-center text-sm text-[#958273]">
        Restoring workspace...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function PageFallback() {
  return (
    <div className="min-h-screen bg-[#F7F3EC] flex items-center justify-center text-sm text-[#958273]">
      Loading...
    </div>
  );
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
                <Route path="/forms" element={<FormsListPage />} />
                <Route path="/forms/:id/builder" element={<FormBuilderPage />} />
                <Route path="/forms/:id/qr" element={<QrStudioPage />} />
                <Route path="/locations" element={<LocationsPage />} />
                <Route path="/submissions" element={<SubmissionsPage />} />
                <Route path="/payments" element={<PaymentManagementPage />} />
                <Route path="/whatsapp" element={<WhatsAppManagementPage />} />
                <Route path="/integrations" element={<IntegrationsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
