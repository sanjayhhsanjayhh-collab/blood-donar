import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Building2,
  ClipboardList,
  Droplets,
  FileCheck2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { NotificationDropdown } from '@/components/shared/NotificationDropdown';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { UserRole } from '@/types';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
}

const ROLE_NAV: Record<UserRole, NavItem[]> = {
  donor: [
    { to: '/donor', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
    { to: '/donor/profile', label: 'Profile & Privacy', icon: <UserCheck className="h-4 w-4" /> },
    { to: '/donor/history', label: 'Donation History', icon: <History className="h-4 w-4" /> },
    { to: '/donor/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
    { to: '/donor/requests', label: 'Blood Requests', icon: <Activity className="h-4 w-4" /> },
  ],
  hospital: [
    { to: '/hospital', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
    { to: '/hospital/requests', label: 'Blood Requests', icon: <ClipboardList className="h-4 w-4" /> },
    { to: '/hospital/inventory', label: 'Blood Inventory', icon: <Package className="h-4 w-4" /> },
    { to: '/hospital/fulfillment', label: 'Fulfillment History', icon: <FileCheck2 className="h-4 w-4" /> },
    { to: '/hospital/find-donors', label: 'Find Donors', icon: <Users className="h-4 w-4" /> },
  ],
  admin: [
    { to: '/admin', label: 'Analytics', icon: <LayoutDashboard className="h-4 w-4" />, end: true },
    { to: '/admin/organizations', label: 'Hospitals & Banks', icon: <Building2 className="h-4 w-4" /> },
    { to: '/admin/requests', label: 'Moderate Requests', icon: <ClipboardList className="h-4 w-4" /> },
    { to: '/admin/users', label: 'Users & Donors', icon: <Users className="h-4 w-4" /> },
    { to: '/admin/inventory', label: 'Network Inventory', icon: <Package className="h-4 w-4" /> },
    { to: '/admin/audit-logs', label: 'Reports & Audit', icon: <ShieldAlert className="h-4 w-4" /> },
  ],
};

export function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  if (!user) return null;
  const items = ROLE_NAV[user.role];

  const content = (
    <div className="flex h-full flex-col border-r border-gray-200 bg-white">
      <div className="flex h-16 items-center justify-between border-b border-gray-200 px-5">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-crimson-700 text-white">
            <Droplets className="h-4 w-4" />
          </span>
          <span className="text-base font-bold text-gray-900">
            LIFE <span className="text-crimson-700">LINK</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-gray-500 hover:bg-gray-100 lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="border-b border-gray-100 px-5 py-4">
        <p className="truncate text-sm font-semibold text-gray-900">{user.full_name}</p>
        <p className="truncate text-xs text-gray-500">{user.email}</p>
        <div className="mt-2 flex items-center gap-2">
          <StatusBadge status={user.role} />
          {user.organization_verification_status && (
            <StatusBadge status={user.organization_verification_status} />
          )}
        </div>
      </div>

      <nav className="flex-1 space-y-1 p-3" aria-label="Dashboard sidebar">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onClose}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-crimson-50 text-crimson-800'
                  : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900'
              }`
            }
          >
            {item.icon}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-gray-200 p-3">
        <button
          type="button"
          onClick={async () => {
            await logout();
            navigate('/');
          }}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-gray-700 hover:bg-red-50 hover:text-crimson-800"
        >
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 lg:block">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-gray-900/40" onClick={onClose} />
          <div className="relative z-10 w-72 max-w-full">{content}</div>
        </div>
      )}
    </>
  );
}

export function DashboardLayout({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-gray-50/70">
      <Sidebar mobileOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-gray-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate text-lg font-semibold text-gray-900">{title}</h1>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/" className="hidden text-xs font-medium text-gray-500 hover:text-gray-900 sm:inline">
              Public Site
            </Link>
            <NotificationDropdown />
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
