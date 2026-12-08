/**
 * Quick Stats Component - Health Distribution Visualization
 */

import { cn } from "@/lib/utils";
import { HealthDistribution } from "@/data/syntheticData";

interface QuickStatsProps {
  healthDistribution?: HealthDistribution;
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

const QuickStats = ({ healthDistribution }: QuickStatsProps) => {
  // Use props or default values
  const stats: StatItem[] = healthDistribution
    ? [
        { label: "Normal", value: healthDistribution.normal, color: "normal" }, 
        { label: "Warning", value: healthDistribution.warning, color: "warning" },
        { label: "Critical", value: healthDistribution.critical, color: "critical" },
        { label: "Offline", value: healthDistribution.offline, color: "primary" },
      ]
    : [
        { label: "Normal", value: 0, color: "normal" },
        { label: "Warning", value: 0, color: "warning" },
        { label: "Critical", value: 0, color: "critical" },
        { label: "Offline", value: 0, color: "primary" },
      ];

  const total = stats.reduce((acc, stat) => acc + stat.value, 0);

  return (
    <div className="bg-card rounded-lg border border-border p-4 shadow-sm">
      <h3 className="font-semibold mb-4">Officer Health Distribution</h3>       

      {/* Progress bar */}
      <div className="h-3 rounded-full overflow-hidden flex bg-muted mb-4">     
        {stats.map((stat, index) => (
          <div
            key={stat.label}
            className={cn(
              "h-full transition-all duration-500",
              colorClasses[stat.color]
            )}
            style={{ width: `${(stat.value / total) * 100}%` }}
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
            <p className="text-xl font-bold font-mono transition-all duration-300">{stat.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default QuickStats;
