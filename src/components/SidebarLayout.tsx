import React, { useState } from 'react';
import {
  Award,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock,
  LayoutDashboard,
  Leaf,
  Lock,
  Menu,
  Plus,
  Settings,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { useClub } from '../context/ClubContext';
import type { NavigationSection } from '../types';
import { GitHubSyncIndicator } from './GitHubSyncIndicator';

interface SidebarLayoutProps {
  activeSection: NavigationSection;
  onNavigate: (section: NavigationSection) => void;
  onQuickLog: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavigationSection;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'log', label: 'Mobile Fasting Log', Icon: Clock },
  { id: 'students', label: 'Students', Icon: Users },
  { id: 'analytics', label: 'Analytics', Icon: BarChart3 },
  { id: 'leaderboard', label: 'Leaderboard', Icon: Award },
  { id: 'settings', label: 'Settings', Icon: Settings },
];

export function SidebarLayout({
  activeSection,
  onNavigate,
  onQuickLog,
  children,
}: SidebarLayoutProps) {
  const {
    syncInfo,
    authRole,
    openAuthModal,
    lockSession,
    activateSandbox,
    deactivateSandbox,
  } = useClub();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeItem =
    NAV_ITEMS.find((n) => n.id === activeSection) ?? NAV_ITEMS[0];

  const handleNavClick = (section: NavigationSection) => {
    onNavigate(section);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#090D0B] text-[#E8EFEA]">
      {/* Desktop Collapsible Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={`hidden lg:flex flex-col border-r border-[#1D2821] bg-[#0D1310] transition-[width] duration-200 shrink-0 ${
          collapsed ? 'w-[74px]' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#1D2821]">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Leaf className="w-4 h-4 text-emerald-400" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="font-display font-semibold text-sm tracking-tight text-[#E8EFEA] truncate">
                  Green Club
                </div>
                <div className="text-[11px] text-[#7D8F84] truncate">
                  Mobile Fasting
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-[#7D8F84] hover:text-[#E8EFEA] hover:bg-[#17201B] transition-colors shrink-0"
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavClick(id)}
                title={collapsed ? label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/25'
                    : 'text-[#9EB0A5] hover:text-[#E8EFEA] hover:bg-[#151E19] border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-emerald-400' : 'text-[#7D8F84]'
                  }`}
                />
                {!collapsed && <span className="truncate">{label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#1D2821] space-y-2">
          {authRole === 'none' ? (
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[#222E27] bg-[#111714] hover:bg-[#18211C] text-xs font-medium text-[#BFD3C7] transition-colors whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              {!collapsed && <span>Unlock Access</span>}
            </button>
          ) : (
            <button
              type="button"
              onClick={lockSession}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-emerald-500/25 bg-emerald-950/25 hover:bg-emerald-950/40 text-xs font-medium text-emerald-300 transition-colors whitespace-nowrap"
            >
              <Unlock className="w-3.5 h-3.5 shrink-0" />
              {!collapsed && (
                <span>
                  {authRole === 'admin' ? 'Admin Unlocked' : 'Member Unlocked'}
                </span>
              )}
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
          className="fixed inset-0 z-50 lg:hidden flex"
        >
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#0D1310] border-r border-[#1D2821] flex flex-col z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-[#1D2821]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                  <Leaf className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <div className="font-display font-semibold text-sm text-[#E8EFEA]">
                    Green Club
                  </div>
                  <div className="text-[11px] text-[#7D8F84]">
                    Mobile Fasting
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-[#9EB0A5] hover:text-[#E8EFEA] hover:bg-[#17201B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map(({ id, label, Icon }) => {
                const active = activeSection === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleNavClick(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/25'
                        : 'text-[#9EB0A5] hover:text-[#E8EFEA] hover:bg-[#151E19] border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-emerald-400' : 'text-[#7D8F84]'
                      }`}
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-[#1D2821]">
              {authRole === 'none' ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAuthModal();
                  }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-[#222E27] bg-[#111714] text-xs font-medium text-[#BFD3C7]"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-300" />
                  <span>Unlock Club Access</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={lockSession}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-emerald-500/25 bg-emerald-950/25 text-xs font-medium text-emerald-300"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>
                    {authRole === 'admin'
                      ? 'Admin Unlocked (Lock)'
                      : 'Member Unlocked (Lock)'}
                  </span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-6 border-b border-[#1D2821] bg-[#0B100E]/95 backdrop-blur-sm sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-[#222E27] bg-[#111714] text-[#9EB0A5] hover:text-[#E8EFEA]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-semibold text-[#E8EFEA] truncate">
              {activeItem.label}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <GitHubSyncIndicator />
            <button
              type="button"
              onClick={onQuickLog}
              className="flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg bg-emerald-500 text-[#07120C] hover:bg-emerald-400 transition-colors text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Log Session</span>
              <span className="sm:hidden">Log</span>
            </button>
          </div>
        </header>

        {/* Honest GitHub Configuration / Sandbox Notice Banner */}
        {syncInfo.mode === 'unconfigured' && (
          <div className="px-4 sm:px-6 py-2.5 bg-amber-950/25 border-b border-amber-500/20 flex flex-wrap items-center justify-between gap-3 text-xs">
            <p className="text-amber-200/90">
              GitHub environment credentials are not configured yet. Configure{' '}
              <span className="font-mono text-amber-100">GITHUB_TOKEN</span>,{' '}
              <span className="font-mono text-amber-100">GITHUB_OWNER</span>, and{' '}
              <span className="font-mono text-amber-100">GITHUB_REPO</span> for
              live commits, or preview workflows in temporary memory.
            </p>
            <button
              type="button"
              onClick={() => void activateSandbox()}
              className="px-3 py-1.5 rounded-md border border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Load Preview Sample Data
            </button>
          </div>
        )}

        {syncInfo.mode !== 'unconfigured' &&
          syncInfo.status === 'failed' &&
          syncInfo.errorMessage && (
            <div className="px-4 sm:px-6 py-2.5 bg-rose-950/35 border-b border-rose-500/30 flex flex-wrap items-center justify-between gap-3 text-xs">
              <p className="text-rose-200">
                <strong className="font-semibold">GitHub Sync Error:</strong>{' '}
                {syncInfo.errorMessage}
              </p>
            </div>
          )}

        {syncInfo.mode === 'sandbox' && (
          <div className="px-4 sm:px-6 py-2 bg-emerald-950/25 border-b border-emerald-500/20 flex flex-wrap items-center justify-between gap-3 text-xs">
            <p className="text-emerald-200/90">
              Preview Sandbox Active · Data is held strictly in server memory for
              exploration and will reset on server restart (no browser storage used).
            </p>
            <button
              type="button"
              onClick={() => void deactivateSandbox()}
              className="px-2.5 py-1 rounded-md border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15 font-medium transition-colors whitespace-nowrap shrink-0"
            >
              Exit Preview Sandbox
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
