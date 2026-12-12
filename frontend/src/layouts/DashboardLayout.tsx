import React, { useMemo, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useIsMutating } from '@tanstack/react-query';
import {
  LayoutDashboard,
  MapPin,
  Settings,
  LogOut,
  Menu,
  X,
  Building2,
  MessageSquare,
  ShieldCheck,
  Loader2,
  Tag,
  ChevronDown,
  ChevronRight,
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

interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    id: 'operations',
    label: 'Hotel Operations',
    items: [
      { to: '/locations', label: 'Rooms & Tables', icon: MapPin, module: 'room_query' },
      { to: '/offers', label: 'Daily Offers', icon: Tag, module: 'whatsapp' },
      { to: '/whatsapp', label: 'WhatsApp Setup', icon: MessageSquare, module: 'whatsapp' },
    ],
  },
  {
    id: 'system',
    label: 'System & Settings',
    items: [
      { to: '/integrations', label: 'Sheets & Settings', icon: Settings },
      { to: '/admin', label: 'Owner Admin', icon: ShieldCheck, adminOnly: true },
    ],
  },
];

export function DashboardLayout() {
  const { user, activeBusiness, businesses, switchBusiness, logout, hasModuleAccess } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switchingBiz, setSwitchingBiz] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    operations: true,
    system: true,
  });

  const isMutating = useIsMutating();
  const networkBusy = isMutating > 0 || switchingBiz;

  const visibleGroups = useMemo(
    () =>
      navGroups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) => {
            if (item.adminOnly) return Boolean(user?.isPlatformAdmin);
            if (item.module) return hasModuleAccess(item.module);
            return true;
          }),
        }))
        .filter((g) => g.items.length > 0),
    [user?.isPlatformAdmin, hasModuleAccess],
  );

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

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

  const renderSidebarNav = (onSelect?: () => void) => (
    <nav className="flex-1 p-3 space-y-2 overflow-y-auto">
      <NavLink
        to="/dashboard"
        onClick={onSelect}
        className={({ isActive }) =>
          `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
            isActive
              ? 'bg-[#E8DCC8] text-[#34251E]'
              : 'text-[#E8DCC8]/90 hover:bg-[#49352A] hover:text-white'
          }`
        }
      >
        <LayoutDashboard className="w-4 h-4 shrink-0" />
        <span>Dashboard</span>
      </NavLink>

      {visibleGroups.map((group) => {
        const isOpen = openGroups[group.id] ?? true;
        return (
          <div key={group.id} className="pt-1">
            <button
              type="button"
              onClick={() => toggleGroup(group.id)}
              className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#D4C0A5] hover:text-white transition-colors"
            >
              <span>{group.label}</span>
              {isOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
            {isOpen && (
              <div className="mt-1 space-y-1 pl-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onSelect}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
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
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F7F3EC] text-[#302720] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-[#34251E] text-[#F7F3EC] border-r border-[#49352A] no-print">
        <div className="h-16 px-6 flex items-center gap-3 border-b border-[#49352A]">
          <div className="w-8 h-8 bg-[#E8DCC8] text-[#34251E] rounded flex items-center justify-center font-editorial font-bold">
            H
          </div>
          <span className="font-semibold text-lg tracking-tight text-white">HotMag</span>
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

        {renderSidebarNav()}

        {/* User Footer */}
        <div className="p-4 border-t border-[#49352A]">
          <div className="mb-3">
            <p className="text-sm font-medium text-white truncate">{user?.fullName}</p>
            <p className="text-xs text-[#D4C0A5] truncate">{user?.email}</p>
          </div>
          <button
            onClick={() => void handleLogout()}
            disabled={signingOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded bg-[#49352A] hover:bg-[#6A5243] text-[#F7F3EC] transition-colors disabled:opacity-60"
          >
            {signingOut ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogOut className="w-3.5 h-3.5" />
            )}
            {signingOut ? 'Signing Out...' : 'Sign Out'}
          </button>
        </div>
      </aside>

      {/* Mobile Header + Drawer */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {networkBusy && (
          <div className="absolute top-0 left-0 right-0 z-30 h-0.5 bg-[#E8DCC8] overflow-hidden pointer-events-none no-print">
            <div className="h-full w-1/3 bg-[#47785B] animate-pulse rounded-r" />
          </div>
        )}
        <header className="md:hidden h-14 bg-[#34251E] text-white px-4 flex items-center justify-between no-print">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-[#E8DCC8] text-[#34251E] rounded flex items-center justify-center font-editorial font-bold text-sm">
              H
            </div>
            <span className="font-semibold">HotMag</span>
          </div>
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="p-2 rounded hover:bg-[#49352A]"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </header>

        {mobileOpen && (
          <div className="md:hidden bg-[#34251E] text-white p-3 space-y-3 border-b border-[#49352A] no-print">
            {businesses.length > 0 && (
              <div className="px-1">
                <label className="block text-[10px] uppercase tracking-wider text-[#D4C0A5] mb-1">
                  Active Property
                </label>
                <select
                  aria-label="Active Property Mobile"
                  disabled={switchingBiz}
                  value={activeBusiness?.id ?? ''}
                  onChange={(e) => void handleBusinessChange(e.target.value)}
                  className="w-full bg-[#49352A] text-white text-sm px-3 py-2 rounded border border-[#958273]/40 focus:outline-none"
                >
                  {businesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {renderSidebarNav(() => setMobileOpen(false))}
            <div className="pt-2 border-t border-[#49352A] flex items-center justify-between gap-2 px-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-white truncate">{user?.fullName}</p>
                <p className="text-[11px] text-[#D4C0A5] truncate">{user?.email}</p>
              </div>
              <button
                onClick={() => void handleLogout()}
                disabled={signingOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded bg-[#49352A] text-[#F7F3EC] disabled:opacity-60 shrink-0"
              >
                {signingOut ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
                {signingOut ? 'Signing Out...' : 'Sign Out'}
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
