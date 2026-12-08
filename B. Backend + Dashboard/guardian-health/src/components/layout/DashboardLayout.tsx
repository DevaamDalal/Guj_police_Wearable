import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AppSidebar } from './AppSidebar';
import { Activity, Bell } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ROLE_LABELS } from '@/types/auth';
import { useAlertsQuery } from '@/lib/query';
import { cn } from '@/lib/utils';

export const DashboardLayout = ({ children, title }: { children: ReactNode; title: string }) => {
  const { user } = useAuth();
  const counts = useAlertsQuery().data?.counts;
  const openAlerts = (counts?.active ?? 0) + (counts?.acknowledged ?? 0);
  const criticalAlerts = counts?.critical ?? 0;

  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="h-16 border-b border-border bg-card/50 backdrop-blur-sm flex items-center justify-between px-6 sticky top-0 z-10">
          <div>
            <h1 className="text-lg font-bold text-foreground">{title}</h1>
            {user && (
              <p className="text-xs text-muted-foreground">
                {user.district} • {ROLE_LABELS[user.role]}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-success/10 text-success text-xs font-medium">
              <Activity className="w-3.5 h-3.5" />
              System Online
            </div>
            {/* Was a decorative button with a permanently-lit red dot; it now
                reflects real open alerts and goes to the Alert Centre. */}
            <Link
              to="/alerts"
              aria-label={
                openAlerts > 0 ? `${openAlerts} open alerts` : 'No open alerts'
              }
              className="relative p-2 rounded-lg hover:bg-muted transition-colors"
            >
              <Bell
                className={cn(
                  'w-5 h-5',
                  criticalAlerts > 0 ? 'text-destructive' : 'text-muted-foreground',
                )}
              />
              {openAlerts > 0 && (
                <span
                  className={cn(
                    'absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center border-2 border-card',
                    criticalAlerts > 0
                      ? 'bg-destructive text-destructive-foreground pulse-alert'
                      : 'bg-warning text-warning-foreground',
                  )}
                >
                  {openAlerts > 99 ? '99+' : openAlerts}
                </span>
              )}
            </Link>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 p-6 overflow-auto">
          {children}
        </main>

        {/* Footer */}
        <footer className="border-t border-border px-6 py-3 text-xs text-muted-foreground bg-card/30">
          © 2026 Surat Police Rural District — Health Monitoring Platform. All rights reserved.
        </footer>
      </div>
    </div>
  );
};
