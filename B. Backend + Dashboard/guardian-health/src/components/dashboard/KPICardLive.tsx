import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type StatusType = "normal" | "warning" | "critical" | "neutral";

interface KPICardProps {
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
    normal: "border-l-[hsl(var(--status-normal))]",
    warning: "border-l-[hsl(var(--status-warning))]",
    critical: "border-l-destructive",
    neutral: "border-l-primary",
};

const KPICardLive = ({
    title,
    value,
    subtitle,
    icon: Icon,
    status = "neutral",
    trend,
    className
}: KPICardProps) => {
    return (
        <div
            className={cn(
                "kpi-card border-l-4",
                statusStyles[status],
                status === "critical" && "glow-critical",
                className
            )}
        >
            <div className="flex items-start justify-between mb-3">
                <div className={cn(
                    "w-10 h-10 rounded-lg flex items-center justify-center",
                    status === "critical" ? "bg-destructive/20" :
                        status === "warning" ? "bg-[hsl(var(--status-warning))]/20" :
                            status === "normal" ? "bg-[hsl(var(--status-normal))]/20" : "bg-primary/20"
                )}>
                    <Icon className={cn(
                        "w-5 h-5",
                        status === "critical" ? "text-destructive" :
                            status === "warning" ? "text-[hsl(var(--status-warning))]" :
                                status === "normal" ? "text-[hsl(var(--status-normal))]" : "text-primary"
                    )} />
                </div>
                {trend && (
                    <div className={cn(
                        "text-xs font-medium px-2 py-1 rounded",
                        trend.isPositive ? "bg-[hsl(var(--status-normal))]/20 text-[hsl(var(--status-normal))]" : "bg-destructive/20 text-destructive"
                    )}>
                        {trend.isPositive ? "↑" : "↓"} {Math.abs(trend.value)}%
                    </div>
                )}
            </div>

            <div className="space-y-1">
                <p className="kpi-label">{title}</p>
                <p className={cn(
                    "kpi-value",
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

export default KPICardLive;
