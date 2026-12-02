import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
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
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';

const navItems = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/forms', label: 'Forms & QR', icon: FileSpreadsheet },
  { to: '/submissions', label: 'Submissions', icon: Inbox },
  { to: '/locations', label: 'Tables & Rooms', icon: MapPin },
  { to: '/payments', label: 'QR Payments', icon: IndianRupee },
  { to: '/whatsapp', label: 'WhatsApp QR', icon: MessageSquare },
  { to: '/integrations', label: 'Sheets & Settings', icon: Settings },
];

export function DashboardLayout() {
  const { user, activeBusiness, businesses, switchBusiness, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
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
              value={activeBusiness?.id ?? ''}
              onChange={(e) => void switchBusiness(e.target.value)}
              className="w-full bg-[#49352A] text-white text-sm pl-8 pr-3 py-2 rounded border border-[#958273]/40 focus:outline-none focus:border-[#E8DCC8]"
            >
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <p className="mt-1.5 text-xs text-[#D4C0A5]">
            {activeBusiness?.category} · {activeBusiness?.role}
          </p>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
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
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded border border-[#958273]/50 text-[#E8DCC8] hover:bg-[#49352A] hover:text-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Header + Drawer */}
      <div className="flex-1 flex flex-col min-w-0">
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
            {navItems.map((item) => {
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
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded text-sm font-medium text-[#E8DCC8]"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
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
