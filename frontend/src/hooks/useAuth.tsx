import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, setActiveBusinessHeader } from '../services/apiClient';
import type { BusinessSummary, ModuleKey, UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  activeBusiness: BusinessSummary | null;
  businesses: BusinessSummary[];
  loading: boolean;
  hasModuleAccess: (module: ModuleKey) => boolean;
  refreshProfile: () => Promise<void>;
  setSessionData: (data: {
    user: UserProfile;
    activeBusiness: BusinessSummary;
    businesses?: BusinessSummary[];
  }) => void;
  switchBusiness: (businessId: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeBusiness, setActiveBusiness] = useState<BusinessSummary | null>(null);
  const [businesses, setBusinesses] = useState<BusinessSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    try {
      const data = await apiRequest<{
        user: UserProfile;
        activeBusiness: BusinessSummary;
        businesses: BusinessSummary[];
      }>('/auth/me');
      setUser(data.user);
      setActiveBusiness(data.activeBusiness);
      setBusinesses(data.businesses);
      setActiveBusinessHeader(data.activeBusiness.id);
    } catch {
      setUser(null);
      setActiveBusiness(null);
      setBusinesses([]);
      setActiveBusinessHeader(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname;
      if (
        p.startsWith('/f/') ||
        p.startsWith('/pay/') ||
        p.startsWith('/wa/') ||
        p === '/privacy' ||
        p === '/privacy-policy' ||
        p === '/terms' ||
        p === '/terms-of-service'
      ) {
        setLoading(false);
        return;
      }
    }
    void refreshProfile();
  }, [refreshProfile]);

  const setSessionData = useCallback(
    (data: {
      user: UserProfile;
      activeBusiness: BusinessSummary;
      businesses?: BusinessSummary[];
    }) => {
      setUser(data.user);
      setActiveBusiness(data.activeBusiness);
      setBusinesses(data.businesses ?? [data.activeBusiness]);
      setActiveBusinessHeader(data.activeBusiness.id);
      setLoading(false);
    },
    [],
  );

  const switchBusiness = useCallback(
    async (businessId: string) => {
      await apiRequest('/auth/switch-business', {
        method: 'POST',
        body: JSON.stringify({ businessId }),
      });
      setActiveBusinessHeader(businessId);
      await refreshProfile();
    },
    [refreshProfile],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      setActiveBusiness(null);
      setBusinesses([]);
      setActiveBusinessHeader(null);
    }
  }, []);

  const hasModuleAccess = useCallback(
    (module: ModuleKey) => {
      if (!user) return false;
      if (user.isPlatformAdmin) return true;
      return Boolean(user.modulePermissions?.[module]);
    },
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        activeBusiness,
        businesses,
        loading,
        hasModuleAccess,
        refreshProfile,
        setSessionData,
        switchBusiness,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
