import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Settings, Bell, Shield, Sliders } from 'lucide-react';

const SettingsPage = () => {
  return (
    <DashboardLayout title="Settings">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
        {[
          { title: 'Health Thresholds', icon: Sliders, desc: 'Configure heart rate, SpO2, and stress alert thresholds.' },
          { title: 'Notification Rules', icon: Bell, desc: 'Set up alert routing and escalation chains.' },
          { title: 'Role Permissions', icon: Shield, desc: 'Manage RBAC overrides and access controls.' },
          { title: 'System Settings', icon: Settings, desc: 'General system configuration and integrations.' },
        ].map((card) => (
          <div key={card.title} className="bg-card border border-border rounded-xl p-6 hover:shadow-md transition-all cursor-pointer group">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mb-3 group-hover:bg-primary/15 transition-colors">
              <card.icon className="w-5 h-5 text-primary" />
            </div>
            <h3 className="text-sm font-bold text-foreground mb-1">{card.title}</h3>
            <p className="text-xs text-muted-foreground">{card.desc}</p>
          </div>
        ))}
      </div>
    </DashboardLayout>
  );
};

export default SettingsPage;
