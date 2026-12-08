import { cn } from "@/lib/utils";

interface QuickStatsProps {
  healthDistribution: {
    normal: number;
    warning: number;
    critical: number;
    offline: number;
  };
}

interface StatItem {
  label: string;
  value: number;
  color: "normal" | "warning" | "critical" | "primary";
}

const colorClasses = {
  normal: "bg-success",
  warning: "bg-warning",
  critical: "bg-destructive",
  primary: "bg-muted-foreground",
};

const DetailedQuickStats = ({ healthDistribution }: QuickStatsProps) => {
  const stats: StatItem[] = [
    { label: "Normal", value: healthDistribution.normal, color: "normal" },
    { label: "Warning", value: healthDistribution.warning, color: "warning" },
    { label: "Critical", value: healthDistribution.critical, color: "critical" },
    { label: "Offline", value: healthDistribution.offline, color: "primary" },
  ];

  const total = stats.reduce((acc, stat) => acc + stat.value, 0);

  return (
    <div className="bg-card rounded-lg border border-border p-4">
      <h3 className="font-semibold text-foreground mb-4">Personnel Health Distribution</h3>

      {/* Progress bar */}
      <div className="h-3 rounded-full overflow-hidden flex bg-muted mb-4">
        {stats.map((stat, index) => (
          <div
            key={stat.label}
            className={cn(
              "h-full transition-all duration-500",
              colorClasses[stat.color]
            )}
            style={{ width: `${total > 0 ? (stat.value / total) * 100 : 0}%` }}
          />
        ))}
      </div>

      {/* Legend */}
      <div className="grid grid-cols-4 gap-4">
        {stats.map((stat) => (
          <div key={stat.label} className="text-center">
            <div className="flex items-center justify-center gap-2 mb-1">
              <div className={cn("w-2 h-2 rounded-full", colorClasses[stat.color])} />
              <span className="text-xs text-muted-foreground">{stat.label}</span>
            </div>
            <p className="text-xl font-bold transition-all duration-300">{stat.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default DetailedQuickStats;
