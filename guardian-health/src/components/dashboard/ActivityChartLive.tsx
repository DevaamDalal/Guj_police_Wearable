import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { ActivityPoint } from "@/data/syntheticData";

interface ActivityChartProps {
    data?: ActivityPoint[];
}
const defaultData: ActivityPoint[] = [];

const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
        return (
            <div className="panel p-3 text-sm">
                <p className="font-medium mb-2">{label}</p>
                <div className="space-y-1">
                    <p className="text-primary">
                        Active Officers: <span className="font-mono font-bold">{payload[0].value}</span>
                    </p>
                    <p className="text-destructive">
                        Alerts: <span className="font-mono font-bold">{payload[1].value}</span>
                    </p>
                </div>
            </div>
        );
    }
    return null;
};

const ActivityChartLive = ({ data }: ActivityChartProps) => {
    const chartData = data && data.length > 0 ? data : defaultData;

    return (
        <div className="panel p-4 h-full">
            <div className="mb-4">
                <h3 className="font-semibold">24-Hour Activity Overview</h3>
                <p className="text-sm text-muted-foreground">Active officers and alerts throughout the day</p>
            </div>

            <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                            <linearGradient id="colorActive" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="hsl(217, 91%, 60%)" stopOpacity={0.3} />
                                <stop offset="95%" stopColor="hsl(217, 91%, 60%)" stopOpacity={0} />
                            </linearGradient>
                            <linearGradient id="colorAlerts" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="hsl(0, 72%, 51%)" stopOpacity={0.3} />
                                <stop offset="95%" stopColor="hsl(0, 72%, 51%)" stopOpacity={0} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis
                            dataKey="time"
                            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                            axisLine={{ stroke: "hsl(var(--border))" }}
                            tickLine={{ stroke: "hsl(var(--border))" }}
                        />
                        <YAxis
                            tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                            axisLine={{ stroke: "hsl(var(--border))" }}
                            tickLine={{ stroke: "hsl(var(--border))" }}
                        />
                        <Tooltip content={<CustomTooltip />} />
                        <Area
                            type="monotone"
                            dataKey="active"
                            stroke="hsl(217, 91%, 60%)"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#colorActive)"
                            animationDuration={500}
                            isAnimationActive={true}
                        />
                        <Area
                            type="monotone"
                            dataKey="alerts"
                            stroke="hsl(0, 72%, 51%)"
                            strokeWidth={2}
                            fillOpacity={1}
                            fill="url(#colorAlerts)"
                            animationDuration={500}
                            isAnimationActive={true}
                        />
                    </AreaChart>
                </ResponsiveContainer>
            </div>

            <div className="flex items-center gap-6 mt-4 text-sm">
                <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded bg-primary" />
                    <span className="text-muted-foreground">Active Officers</span>
                </div>
                <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded bg-destructive" />
                    <span className="text-muted-foreground">Alerts</span>
                </div>
            </div>
        </div>
    );
};

export default ActivityChartLive;
