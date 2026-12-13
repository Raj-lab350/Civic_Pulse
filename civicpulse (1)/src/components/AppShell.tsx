import React, { useState } from 'react';
import {
  BarChart3,
  Bell,
  BrainCircuit,
  Compass,
  FileText,
  Hammer,
  Home,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Plus,
  Shield,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { type UserProfileRecord } from '../services/civicService';

export interface NavItem {
  id: string;
  label: string;
  icon: typeof Home;
  badgeCount?: number;
}

interface AppShellProps {
  profile: UserProfileRecord;
  activeNav: string;
  onSelectNav: (id: string) => void;
  onSignOut: () => void;
  onOpenReportModal?: () => void;
  onOpenLanding: () => void;
  onOpenTransparency: () => void;
  unreadNotifications: number;
  children: React.ReactNode;
}

export function AppShell({
  profile,
  activeNav,
  onSelectNav,
  onSignOut,
  onOpenReportModal,
  onOpenLanding,
  onOpenTransparency,
  unreadNotifications,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: NavItem[] =
    profile.role === 'admin'
      ? [
          { id: 'admin-command', label: 'Command Queue', icon: Shield },
          { id: 'admin-analytics', label: 'Analytics', icon: BarChart3 },
          { id: 'admin-intelligence', label: 'City Intelligence', icon: BrainCircuit },
          { id: 'admin-team', label: 'Team & Roles', icon: Users },
          { id: 'citizen-overview', label: 'Citizen Portal', icon: LayoutDashboard },
          { id: 'citizen-notifications', label: 'Notifications', icon: Bell, badgeCount: unreadNotifications },
        ]
      : profile.role === 'worker'
      ? [
          { id: 'worker-tasks', label: 'Assigned Tasks', icon: Hammer },
          { id: 'citizen-nearby', label: 'Bhopal Map', icon: MapPin },
          { id: 'citizen-notifications', label: 'Notifications', icon: Bell, badgeCount: unreadNotifications },
          { id: 'citizen-profile', label: 'My Profile', icon: UserIcon },
        ]
      : [
          { id: 'citizen-overview', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'citizen-complaints', label: 'My Complaints', icon: FileText },
          { id: 'citizen-nearby', label: 'Nearby Map', icon: MapPin },
          { id: 'citizen-notifications', label: 'Notifications', icon: Bell, badgeCount: unreadNotifications },
          { id: 'citizen-profile', label: 'Profile', icon: UserIcon },
        ];

  const renderNavLinks = (closeOnSelect: boolean) => (
    <div className="flex flex-col h-full justify-between">
      <div className="space-y-6">
        <div className="px-3 pt-1">
          <button
            type="button"
            onClick={onOpenLanding}
            className="text-xl font-extrabold tracking-tight text-white font-display"
          >
            CivicPulse
          </button>
          <p className="text-[11px] text-slate-400 mt-0.5 capitalize">{profile.role} Workspace</p>
        </div>

        {onOpenReportModal && (
          <div className="px-2">
            <button
              type="button"
              onClick={() => {
                if (closeOnSelect) setMobileOpen(false);
                onOpenReportModal();
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>REPORT A PROBLEM</span>
            </button>
          </div>
        )}

        <nav aria-label="Sidebar navigation" className="space-y-1 px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNav(item.id);
                  if (closeOnSelect) setMobileOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-blue-600/20 text-white border border-blue-500/40'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <span className="inline-flex items-center gap-3 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-400' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badgeCount && item.badgeCount > 0 ? (
                  <span className="text-xs font-mono tabular-nums text-teal-300">{item.badgeCount}</span>
                ) : null}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              if (closeOnSelect) setMobileOpen(false);
              onOpenTransparency();
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors"
          >
            <Compass className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Public Transparency</span>
          </button>
        </nav>
      </div>

      <div className="p-3 border-t border-slate-800 space-y-3">
        <div className="px-2">
          <p className="text-xs font-semibold text-white truncate">{profile.displayName}</p>
          <p className="text-[11px] text-slate-400 truncate">{profile.email}</p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#081226] border-r border-slate-800 py-5">
        {renderNavLinks(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[70] lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/70" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[80vw] bg-[#081226] py-5 flex flex-col z-10">
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1"
            >
              <X className="w-5 h-5" />
            </button>
            {renderNavLinks(true)}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-30 h-14 bg-[#081226] text-white border-b border-slate-800 px-4 flex items-center justify-between">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setMobileOpen(true)}
            className="p-2 -ml-2 text-slate-200 hover:text-white"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold font-display text-base">CivicPulse</span>
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => onSelectNav('citizen-notifications')}
            className="relative p-2 text-slate-200 hover:text-white"
          >
            <Bell className="w-5 h-5" />
            {unreadNotifications > 0 && (
              <span className="absolute top-1 right-1 text-[10px] font-mono font-bold text-teal-300">
                {unreadNotifications}
              </span>
            )}
          </button>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">{children}</main>
      </div>
    </div>
  );
}
