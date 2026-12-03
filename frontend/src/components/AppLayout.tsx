import React, { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Briefcase,
  CheckSquare,
  FilePlus2,
  FileText,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Scale,
  Settings2,
  ShieldCheck,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { alertsApi } from '../api/client';
import { ROLE_LABELS, useAuth } from '../context/AuthContext';
import type { Role } from '../types/api';
import { NotificationBell } from './NotificationBell';
import { SyntheticDataFooter } from './SyntheticDataFooter';

interface NavItem {
  label: string;
  to: string;
  end?: boolean;
  matchPrefixes?: string[];
  showAlertBadge?: boolean;
  icon: React.ReactNode;
}

const ROLE_NAV_ITEMS: Record<Role, NavItem[]> = {
  CUSTOMER: [
    {
      label: 'Overview',
      to: '/customer',
      end: true,
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      label: 'Financial Profile',
      to: '/customer/profile',
      icon: <UserCircle className="h-4 w-4" />,
    },
    {
      label: 'New Application',
      to: '/customer/applications/new',
      icon: <FilePlus2 className="h-4 w-4" />,
    },
    {
      label: 'My Applications',
      to: '/customer/applications',
      icon: <FileText className="h-4 w-4" />,
    },
    {
      label: 'Notifications',
      to: '/customer/notifications',
      icon: <Bell className="h-4 w-4" />,
    },
  ],
  ANALYST: [
    {
      label: 'Work Queue',
      to: '/analyst',
      end: true,
      matchPrefixes: ['/analyst/cases'],
      icon: <Briefcase className="h-4 w-4" />,
    },
    {
      label: 'Portfolio Dashboard',
      to: '/analyst/dashboard',
      icon: <BarChart3 className="h-4 w-4" />,
    },
    {
      label: 'Alerts',
      to: '/analyst/alerts',
      showAlertBadge: true,
      icon: <AlertTriangle className="h-4 w-4" />,
    },
    {
      label: 'Notifications',
      to: '/analyst/notifications',
      icon: <Bell className="h-4 w-4" />,
    },
  ],
  MANAGER: [
    {
      label: 'Overview',
      to: '/manager',
      end: true,
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      label: 'Case Queue',
      to: '/analyst',
      end: true,
      matchPrefixes: ['/analyst/cases'],
      icon: <Briefcase className="h-4 w-4" />,
    },
    {
      label: 'Second Approvals',
      to: '/manager/second-approvals',
      icon: <CheckSquare className="h-4 w-4" />,
    },
    {
      label: 'Appeals Queue',
      to: '/manager/appeals',
      icon: <Scale className="h-4 w-4" />,
    },
    {
      label: 'Staff Alerts',
      to: '/manager/alerts',
      showAlertBadge: true,
      icon: <AlertTriangle className="h-4 w-4" />,
    },
    {
      label: 'Portfolio Dashboard',
      to: '/manager/dashboard',
      icon: <BarChart3 className="h-4 w-4" />,
    },
    {
      label: 'Model Monitoring',
      to: '/manager/model-monitoring',
      icon: <Activity className="h-4 w-4" />,
    },
    {
      label: 'Policy Rules',
      to: '/manager/rules',
      icon: <Settings2 className="h-4 w-4" />,
    },
    {
      label: 'Notifications',
      to: '/manager/notifications',
      icon: <Bell className="h-4 w-4" />,
    },
  ],
  ADMIN: [
    {
      label: 'User Management',
      to: '/admin',
      end: true,
      icon: <Users className="h-4 w-4" />,
    },
    {
      label: 'Policy Rules',
      to: '/admin/rules',
      icon: <Settings2 className="h-4 w-4" />,
    },
    {
      label: 'Notifications',
      to: '/admin/notifications',
      icon: <Bell className="h-4 w-4" />,
    },
  ],
};

const ROLE_BADGE_CLASSES: Record<Role, string> = {
  CUSTOMER: 'bg-sky-50 text-sky-700 ring-sky-200',
  ANALYST: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  MANAGER: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  ADMIN: 'bg-purple-50 text-purple-700 ring-purple-200',
};

export function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [openAlertCount, setOpenAlertCount] = useState(0);

  const isStaff = user?.role === 'ANALYST' || user?.role === 'MANAGER';

  const fetchAlertCount = useCallback(async () => {
    if (!isStaff) return;
    try {
      const res = await alertsApi.list({
        alert_status: 'OPEN',
        page: 1,
        page_size: 1,
      });
      setOpenAlertCount(res.open_count);
    } catch {
      // Non-blocking badge fetch
    }
  }, [isStaff]);

  useEffect(() => {
    if (!isStaff) return;
    void fetchAlertCount();
    const handler = () => {
      void fetchAlertCount();
    };
    window.addEventListener('finora:alerts-updated', handler);
    return () => {
      window.removeEventListener('finora:alerts-updated', handler);
    };
  }, [fetchAlertCount, isStaff]);

  if (!user) return null;

  const navItems = ROLE_NAV_ITEMS[user.role];

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary navigation">
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) => {
            const active =
              isActive ||
              Boolean(
                item.matchPrefixes?.some((prefix) =>
                  location.pathname.startsWith(prefix)
                )
              );
            return `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              active
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`;
          }}
        >
          {item.icon}
          <span className="flex-1">{item.label}</span>
          {item.showAlertBadge && openAlertCount > 0 && (
            <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold leading-none text-white">
              {openAlertCount > 99 ? '99+' : openAlertCount}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col bg-slate-900 text-white lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-slate-800 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 shadow-inner">
            <Landmark className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-white">Finora</p>
            <p className="text-[11px] font-medium text-slate-400">
              Credit &amp; Risk Platform
            </p>
          </div>
        </div>

        <div className="px-5 pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {ROLE_LABELS[user.role]} Workspace
          </p>
        </div>

        {renderNavLinks()}

        <div className="border-t border-slate-800 p-4">
          <div className="flex items-center gap-2.5 rounded-xl bg-slate-800/70 px-3 py-2.5 text-xs text-slate-300">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span className="leading-snug">
              AI advises only; humans make every final credit decision.
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-xs flex-col bg-slate-900 text-white shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600">
                  <Landmark className="h-5 w-5 text-white" />
                </div>
                <span className="text-base font-bold tracking-tight">Finora</span>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(() => setSidebarOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-sm sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 lg:hidden">
              <Landmark className="h-5 w-5 text-indigo-600" />
              <span className="font-bold text-slate-900">Finora</span>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <NotificationBell />

            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-900">
                {user.full_name}
              </p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>

            <span
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${ROLE_BADGE_CLASSES[user.role]}`}
            >
              {ROLE_LABELS[user.role]}
            </span>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              <span>{loggingOut ? 'Signing out…' : 'Logout'}</span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>

        {/* Permanent Synthetic Data Notice Footer */}
        <SyntheticDataFooter />
      </div>
    </div>
  );
}
