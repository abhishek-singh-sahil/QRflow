import React, { useMemo, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useIsFetching, useIsMutating } from '@tanstack/react-query';
import {
  LayoutDashboard,
  FileSpreadsheet,
  Inbox,
  MapPin,
  Settings,
  LogOut,
  Menu,
  X,
  Building2,
  IndianRupee,
  MessageSquare,
  ShieldCheck,
  Loader2,
  Tag,
  Printer,
  Database,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import type { ModuleKey } from '../types';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  module?: ModuleKey;
  adminOnly?: boolean;
}

const allNavItems: NavItem[] = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/forms', label: 'Forms & QR', icon: FileSpreadsheet, module: 'form' },
  { to: '/submissions', label: 'Submissions', icon: Inbox, module: 'form' },
  { to: '/locations', label: 'Tables & Rooms', icon: MapPin, module: 'form' },
  { to: '/payments', label: 'QR Payments', icon: IndianRupee, module: 'payment' },
  { to: '/whatsapp', label: 'WhatsApp QR', icon: MessageSquare, module: 'whatsapp' },
  { to: '/offers', label: 'Daily Offers', icon: Tag, module: 'whatsapp' },
  { to: '/logs', label: 'Reception Logs', icon: Printer, module: 'whatsapp' },
  { to: '/api-dashboard', label: 'External API Data', icon: Database, module: 'whatsapp' },
  { to: '/integrations', label: 'Sheets & Settings', icon: Settings },
  { to: '/admin', label: 'Owner Admin', icon: ShieldCheck, adminOnly: true },
];

export function DashboardLayout() {
  const { user, activeBusiness, businesses, switchBusiness, logout, hasModuleAccess } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switchingBiz, setSwitchingBiz] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const isFetching = useIsFetching();
  const isMutating = useIsMutating();
  const networkBusy = isFetching > 0 || isMutating > 0 || switchingBiz;

  const visibleNavItems = useMemo(
    () =>
      allNavItems.filter((item) => {
        if (item.adminOnly) return Boolean(user?.isPlatformAdmin);
        if (item.module) return hasModuleAccess(item.module);
        return true;
      }),
    [user?.isPlatformAdmin, hasModuleAccess],
  );

  const handleBusinessChange = async (bizId: string) => {
    setSwitchingBiz(true);
    try {
      await switchBusiness(bizId);
    } finally {
      setSwitchingBiz(false);
    }
  };

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
      navigate('/login');
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F3EC] text-[#302720] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-[#34251E] text-[#F7F3EC] border-r border-[#49352A] no-print">
        <div className="h-16 px-6 flex items-center gap-3 border-b border-[#49352A]">
          <div className="w-8 h-8 bg-[#E8DCC8] text-[#34251E] rounded flex items-center justify-center font-editorial font-bold">
            Q
          </div>
          <span className="font-semibold text-lg tracking-tight text-white">QRFlow</span>
          {user?.isPlatformAdmin && (
            <span className="ml-auto text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-[#47785B] text-white font-semibold">
              Owner
            </span>
          )}
        </div>

        {/* Business Switcher */}
        <div className="p-4 border-b border-[#49352A]">
          <label className="block text-[11px] uppercase tracking-wider text-[#D4C0A5] mb-1.5">
            Active Property
          </label>
          <div className="relative">
            <Building2 className="w-4 h-4 text-[#D4C0A5] absolute left-2.5 top-2.5 pointer-events-none" />
            <select
              aria-label="Active Property"
              disabled={switchingBiz}
              value={activeBusiness?.id ?? ''}
              onChange={(e) => void handleBusinessChange(e.target.value)}
              className="w-full bg-[#49352A] text-white text-sm pl-8 pr-3 py-2 rounded border border-[#958273]/40 focus:outline-none focus:border-[#E8DCC8] disabled:opacity-60"
            >
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <p className="mt-1.5 text-xs text-[#D4C0A5]">
            {switchingBiz ? 'Switching property...' : `${activeBusiness?.category} · ${activeBusiness?.role}`}
          </p>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#E8DCC8] text-[#34251E]'
                      : 'text-[#E8DCC8]/85 hover:bg-[#49352A] hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="p-4 border-t border-[#49352A]">
          <div className="mb-3">
            <p className="text-sm font-medium text-white truncate">{user?.fullName}</p>
            <p className="text-xs text-[#D4C0A5] truncate">{user?.email}</p>
          </div>
          <button
            type="button"
            disabled={signingOut}
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded border border-[#958273]/50 text-[#E8DCC8] hover:bg-[#49352A] hover:text-white transition-colors disabled:opacity-60 cursor-pointer"
          >
            {signingOut ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
            {signingOut ? 'Signing out...' : 'Sign Out'}
          </button>
        </div>
      </aside>

      {/* Mobile Header + Drawer */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* Global slim progress bar while any query/mutation is running */}
        <div
          aria-hidden="true"
          className={`h-0.5 w-full bg-[#E8DCC8] overflow-hidden transition-opacity duration-200 no-print ${
            networkBusy ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="h-full w-1/3 bg-[#49352A] animate-[loading-bar_1.1s_ease-in-out_infinite]" />
        </div>

        <header className="md:hidden h-14 bg-[#34251E] text-white px-4 flex items-center justify-between no-print">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 bg-[#E8DCC8] text-[#34251E] rounded flex items-center justify-center font-editorial font-bold text-sm">
              Q
            </div>
            <span className="font-semibold">QRFlow</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle navigation"
            className="p-2 text-[#E8DCC8]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </header>

        {mobileOpen && (
          <div className="md:hidden bg-[#34251E] text-white px-4 pb-4 space-y-1 border-b border-[#49352A] no-print">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded text-sm font-medium ${
                      isActive ? 'bg-[#E8DCC8] text-[#34251E]' : 'text-[#E8DCC8]'
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
            <button
              type="button"
              disabled={signingOut}
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded text-sm font-medium text-[#E8DCC8] disabled:opacity-60"
            >
              {signingOut ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
              {signingOut ? 'Signing out...' : 'Sign Out'}
            </button>
          </div>
        )}

        <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
