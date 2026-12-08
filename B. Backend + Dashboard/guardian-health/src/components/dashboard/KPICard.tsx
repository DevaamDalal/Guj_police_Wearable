import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type StatusType = "normal" | "warning" | "critical" | "neutral";
type VariantType = "success" | "warning" | "destructive" | "default";

interface KPICardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  status?: StatusType;
  variant?: VariantType;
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

const resolveStatus = (
  status: StatusType | undefined,
  variant: VariantType | undefined
): StatusType => {
  if (status) return status;

  switch (variant) {
    case "success":
      return "normal";
    case "warning":
      return "warning";
    case "destructive":
      return "critical";
    case "default":
    default:
      return "neutral";
  }
};

const KPICard = ({
  title,
  value,
  subtitle,
  icon: Icon,
  status,
  variant,
  trend,
  className,
}: KPICardProps) => {
  const resolvedStatus = resolveStatus(status, variant);

  return (
    <div
      className={cn(
        "bg-card rounded-lg border border-border p-4 shadow-sm transition-all duration-300 hover:shadow-md border-l-4",
        statusStyles[resolvedStatus],
        resolvedStatus === "critical" &&
        "border-destructive",
        className
      )}
    >
      <div className="flex items-start justify-between">
        <div
          className={cn(
            "w-10 h-10 rounded-lg flex items-center justify-center",
            resolvedStatus === "critical"
              ? "bg-destructive/20"
              : resolvedStatus === "warning"
                ? "bg-warning/20"
                : resolvedStatus === "normal"
                  ? "bg-success/20"
                  : "bg-primary/20"
          )}
        >
          <Icon
            className={cn(
              "w-5 h-5",
              resolvedStatus === "critical"
                ? "text-destructive"
                : resolvedStatus === "warning"
                  ? "text-warning"
                  : resolvedStatus === "normal"
                    ? "text-success"
                    : "text-primary"
            )}
          />
        </div>

        {trend && (
          <div
            className={cn(
              "text-xs font-medium px-2 py-1 rounded",
              trend.isPositive
                ? "bg-success/20 text-success"
                : "bg-destructive/20 text-destructive"
            )}
          >
            {trend.isPositive ? "↑" : "↓"} {Math.abs(trend.value)}%
          </div>
        )}
      </div>

      <div className="mt-4 space-y-1">
        <p className="text-sm font-medium text-muted-foreground">
          {title}
        </p>

        <p
          className={cn(
            "text-2xl font-bold font-mono tracking-tight",
            resolvedStatus === "critical" &&
            "text-destructive"
          )}
        >
          {value}
        </p>

        {subtitle && (
          <p className="text-xs text-muted-foreground">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
};

export default KPICard;