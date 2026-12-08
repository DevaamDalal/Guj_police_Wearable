import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

interface ActivityChartProps {
  data?: Array<{
    time: string;
    active: number;
    alerts: number;
  }>;
}

const defaultData = [
  { time: "00:00", active: 120, alerts: 2 },
  { time: "02:00", active: 100, alerts: 1 },
  { time: "04:00", active: 80, alerts: 0 },
  { time: "06:00", active: 160, alerts: 3 },
  { time: "08:00", active: 250, alerts: 5 },
  { time: "10:00", active: 320, alerts: 4 },
  { time: "12:00", active: 280, alerts: 6 },
  { time: "14:00", active: 340, alerts: 8 },
  { time: "16:00", active: 360, alerts: 7 },
  { time: "18:00", active: 320, alerts: 9 },
  { time: "20:00", active: 240, alerts: 5 },
  { time: "22:00", active: 160, alerts: 3 },
];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-card border border-border rounded-lg p-3 text-sm shadow-lg">
        <p className="font-medium mb-2 text-foreground">{label}</p>
        <div className="space-y-1">
          <p className="text-primary">
            Active: <span className="font-mono font-bold">{payload[0].value}</span>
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

const DetailedActivityChart = ({ data }: ActivityChartProps) => {
  const chartData = data && data.length > 0 ? data : defaultData;

  return (
    <div className="bg-card rounded-lg border border-border p-4">
      <div className="mb-4">
        <h3 className="font-semibold text-foreground">24-Hour Activity Overview</h3>
        <p className="text-sm text-muted-foreground">Active personnel and alerts throughout the day</p>
      </div>

      <div className="h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorActive" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(252, 32%, 30%)" stopOpacity={0.3} />
                <stop offset="95%" stopColor="hsl(252, 32%, 30%)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="colorAlerts" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(0, 72%, 51%)" stopOpacity={0.3} />
                <stop offset="95%" stopColor="hsl(0, 72%, 51%)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(240, 12%, 88%)" vertical={false} />
            <XAxis
              dataKey="time"
              stroke="hsl(240, 10%, 46%)"
              style={{ fontSize: "12px" }}
            />
            <YAxis
              stroke="hsl(240, 10%, 46%)"
              style={{ fontSize: "12px" }}
              yAxisId="left"
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              stroke="hsl(240, 10%, 46%)"
              style={{ fontSize: "12px" }}
            />
            <Tooltip content={<CustomTooltip />} />
            <Area
              yAxisId="left"
              type="monotone"
              dataKey="active"
              stroke="hsl(252, 32%, 30%)"
              fillOpacity={1}
              fill="url(#colorActive)"
              name="Active"
            />
            <Area
              yAxisId="right"
              type="monotone"
              dataKey="alerts"
              stroke="hsl(0, 72%, 51%)"
              fillOpacity={1}
              fill="url(#colorAlerts)"
              name="Alerts"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default DetailedActivityChart;
