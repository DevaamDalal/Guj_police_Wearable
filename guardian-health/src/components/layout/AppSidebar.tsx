import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  AlertTriangle,
  Shield,
  ChevronLeft,
  ChevronRight,
  LogOut,
  MapPin,
  ClipboardList,
  Map,
  EyeOff,
  UserCog,
  BarChart3,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ROLE_LABELS, isSuperAdmin, isDivisionHead } from '@/types/auth';
import { useAlertsQuery } from '@/lib/query';
import { cn } from '@/lib/utils';

import SuratLogo from "@/assets/SuratLogo.png";
export const AppSidebar = () => {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, sessionUser, logout, clearViewScope, isScopedView } = useAuth();

  const isAdmin = isSuperAdmin(user?.role);
  const isDistrictManager = isDivisionHead(user?.role);

  // Same cached query the feeds use, so the badge costs no extra request.
  const counts = useAlertsQuery().data?.counts;
  const openAlerts = (counts?.active ?? 0) + (counts?.acknowledged ?? 0);
  const criticalAlerts = counts?.critical ?? 0;

  type NavItem = {
    icon: typeof LayoutDashboard;
    label: string;
    path: string;
    /** Count of items waiting on this page, rendered as a pill. */
    badge?: number;
    /** Renders the badge as a pulsing destructive pill rather than a muted one. */
    urgent?: boolean;
  };

  const NAV_ITEMS: NavItem[] = [
    { icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard' },
    // District Overview only for admin & district manager
    ...(isAdmin || isDistrictManager
      ? [{ icon: MapPin, label: 'District Overview', path: '/district-overview' }]
      : []),
    // Live Map is restricted to the super admin (RA-0001)
    ...(isAdmin ? [{ icon: Map, label: 'Live Map', path: '/live-map' }] : []),
    // Fleet Analytics & Telemetry for admin & division heads
    ...(isAdmin || isDistrictManager
      ? [{ icon: BarChart3, label: 'Analytics', path: '/analytics' }]
      : []),
    { icon: Users, label: 'Officers', path: '/officers' },
    { icon: Users, label: 'Personnel', path: '/personnel' },
    // Management/Transfers — available to all roles
    { icon: ClipboardList, label: 'Transfers', path: '/transfer' },
    { icon: AlertTriangle, label: 'Alerts', path: '/alerts', badge: openAlerts, urgent: criticalAlerts > 0 },
    { icon: UserCog, label: 'My Profile', path: '/profile' },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleExitScopedView = async () => {
    await clearViewScope();
    navigate('/dashboard');
  };

  return (
    <aside
      className={cn(
        'h-screen flex flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border transition-all duration-300 sticky top-0',
        collapsed ? 'w-[68px]' : 'w-[260px]'
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-4 h-16 border-b border-sidebar-border">
        <div className="w-9 h-9 rounded-lg gradient-accent flex items-center justify-center flex-shrink-0">
          <img src={SuratLogo} alt="Logo" width={20} height={20} className="object-contain" />
        </div>
        {!collapsed && (
          <div className="animate-fade-in overflow-hidden">
            <p className="text-sm font-bold tracking-tight truncate">Surat Police</p>
            <p className="text-[11px] text-sidebar-muted truncate">Health Monitor</p>
          </div>
        )}
      </div>

      {/* Live indicator */}
      <div className={cn('px-4 py-2 border-b border-sidebar-border', collapsed && 'px-2')}>
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-success"></span>
          </span>
          {!collapsed && <span className="text-xs text-sidebar-muted">Live Monitoring</span>}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-3 px-2 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all',
                isActive
                  ? 'bg-sidebar-accent text-sidebar-primary'
                  : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground'
              )}
            >
              <div className="relative flex-shrink-0">
                <item.icon className={cn('w-5 h-5', isActive && 'text-sidebar-primary')} />
                {/* Collapsed rail still has to show that something is waiting. */}
                {collapsed && !!item.badge && (
                  <span
                    className={cn(
                      'absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border-2 border-sidebar',
                      item.urgent ? 'bg-destructive' : 'bg-warning'
                    )}
                  />
                )}
              </div>
              {!collapsed && <span className="animate-fade-in flex-1">{item.label}</span>}
              {!collapsed && !!item.badge && (
                <span
                  className={cn(
                    'animate-fade-in text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center',
                    item.urgent
                      ? 'bg-destructive text-destructive-foreground pulse-alert'
                      : 'bg-warning/20 text-warning'
                  )}
                >
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* User section */}
      <div className="border-t border-sidebar-border p-3">
        {user && !collapsed && (
          <div className="mb-2 px-2 animate-fade-in">
            <p className="text-sm font-semibold truncate">{user.name}</p>
            <p className="text-[11px] text-sidebar-muted">{ROLE_LABELS[user.role]}</p>
            {user.district && (
              <p className="text-[10px] text-sidebar-muted">{user.district}</p>
            )}
            {isScopedView && sessionUser && (
              <p className="text-[10px] text-sidebar-muted">Viewing as scoped user</p>
            )}
          </div>
        )}
        {isScopedView && !collapsed && (
          <button
            onClick={handleExitScopedView}
            className="w-full mb-2 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs text-sidebar-foreground/80 hover:bg-sidebar-accent/50 transition-colors"
          >
            <EyeOff className="w-3.5 h-3.5" /> Exit Scoped View
          </button>
        )}
        <div className="flex items-center gap-1">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm text-sidebar-foreground/60 hover:bg-sidebar-accent/50 transition-colors"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <button
            onClick={handleLogout}
            className="flex items-center justify-center px-3 py-2 rounded-lg text-sm text-sidebar-foreground/60 hover:bg-destructive/20 hover:text-destructive transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};
