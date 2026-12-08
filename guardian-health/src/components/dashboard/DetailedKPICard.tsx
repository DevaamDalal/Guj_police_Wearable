import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type StatusType = "normal" | "warning" | "critical" | "neutral";

interface DetailedKPICardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  status?: StatusType;
  trend?: {
    value: number;
    isPositive: boolean;
  };
  className?: string;
}

const statusStyles: Record<StatusType, string> = {
  normal: "border-l-success",
  warning: "border-l-warning",
  critical: "border-l-destructive",
  neutral: "border-l-primary",
};

const DetailedKPICard = ({ 
  title, 
  value, 
  subtitle, 
  icon: Icon, 
  status = "neutral",
  trend,
  className 
}: DetailedKPICardProps) => {
  return (
    <div 
      className={cn(
        "border-l-4 bg-card rounded-lg border border-border p-4 transition-all hover:shadow-md",
        statusStyles[status],
        className
      )}
    >
      <div className="flex items-start justify-between mb-3">
        <div className={cn(
          "w-10 h-10 rounded-lg flex items-center justify-center",
          status === "critical" ? "bg-destructive/10" : 
          status === "warning" ? "bg-warning/10" :
          status === "normal" ? "bg-success/10" : "bg-primary/10"
        )}>
          <Icon className={cn(
            "w-5 h-5",
            status === "critical" ? "text-destructive" : 
            status === "warning" ? "text-warning" :
            status === "normal" ? "text-success" : "text-primary"
          )} />
        </div>
        {trend && (
          <div className={cn(
            "text-xs font-medium px-2 py-1 rounded",
            trend.isPositive ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"
          )}>
            {trend.isPositive ? "↑" : "↓"} {Math.abs(trend.value)}%
          </div>
        )}
      </div>
      
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground font-medium">{title}</p>
        <p className={cn(
          "text-2xl font-bold tracking-tight",
          status === "critical" && "text-destructive"
        )}>
          {value}
        </p>
        {subtitle && (
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        )}
      </div>
    </div>
  );
};

export default DetailedKPICard;
