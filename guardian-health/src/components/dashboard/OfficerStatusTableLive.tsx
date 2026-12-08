import { MapPin, Activity, Clock, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { OfficerVitals } from "@/data/syntheticData";

type HealthStatus = "normal" | "warning" | "critical" | "offline";

interface Officer {
    id: string;
    name: string;
    rank: string;
    station: string;
    status: HealthStatus;
    heartRate: number;
    location: string;
    lastUpdate: string;
    dutyHours: number;
}

interface OfficerStatusTableLiveProps {
    officers?: OfficerVitals[];
}

const statusConfig = {
    normal: { label: "Normal", class: "bg-[hsl(var(--status-normal))]/20 text-[hsl(var(--status-normal))] border-[hsl(var(--status-normal))]/30" },
    warning: { label: "Warning", class: "bg-[hsl(var(--status-warning))]/20 text-[hsl(var(--status-warning))] border-[hsl(var(--status-warning))]/30" },
    critical: { label: "Critical", class: "bg-destructive/20 text-destructive border-destructive/30" },
    offline: { label: "Offline", class: "bg-muted text-muted-foreground border-muted" },
};

const OfficerStatusTableLive = ({ officers }: OfficerStatusTableLiveProps) => {
    const displayOfficers: Officer[] = officers && officers.length > 0
        ? officers.map(o => ({
            id: o.id,
            name: o.name,
            rank: o.rank,
            station: o.station,
            status: o.status,
            heartRate: o.heartRate,
            location: o.location,
            lastUpdate: o.lastUpdate,
            dutyHours: o.dutyHours,
        }))
        : [];

    return (
        <div className="panel h-full flex flex-col">
            <div className="p-4 border-b border-border flex items-center justify-between">
                <div>
                    <h3 className="font-semibold">Officer Status Monitor</h3>
                    <p className="text-sm text-muted-foreground">Real-time health and location tracking</p>
                </div>
                <Button variant="outline" size="sm">
                    View All Officers
                </Button>
            </div>

            <div className="flex-1 overflow-auto">
                <Table>
                    <TableHeader>
                        <TableRow className="hover:bg-transparent border-border">
                            <TableHead className="text-muted-foreground">Officer</TableHead>
                            <TableHead className="text-muted-foreground">Status</TableHead>
                            <TableHead className="text-muted-foreground">Heart Rate</TableHead>
                            <TableHead className="text-muted-foreground">Location</TableHead>
                            <TableHead className="text-muted-foreground">Duty Hours</TableHead>
                            <TableHead className="text-muted-foreground w-12"></TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {displayOfficers.length === 0 && (
                            <TableRow className="border-border hover:bg-transparent">
                                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                                    No officers available in the current scope
                                </TableCell>
                            </TableRow>
                        )}
                        {displayOfficers.map((officer) => (
                            <TableRow
                                key={officer.id}
                                className={cn(
                                    "border-border cursor-pointer transition-all duration-300",
                                    officer.status === "critical" && "bg-destructive/5"
                                )}
                            >
                                <TableCell>
                                    <div className="flex items-center gap-3">
                                        <div className={cn(
                                            "status-dot",
                                            `status-${officer.status}`
                                        )} />
                                        <div>
                                            <p className="font-medium">{officer.name}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {officer.rank} • <span className="data-mono">{officer.id}</span>
                                            </p>
                                        </div>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <Badge
                                        variant="outline"
                                        className={cn("text-xs font-medium", statusConfig[officer.status].class)}
                                    >
                                        {statusConfig[officer.status].label}
                                    </Badge>
                                </TableCell>
                                <TableCell>
                                    <div className="flex items-center gap-2">
                                        <Activity className={cn(
                                            "w-4 h-4",
                                            officer.status === "critical" && "text-destructive",
                                            officer.status === "warning" && "text-[hsl(var(--status-warning))]",
                                            officer.status === "normal" && "text-[hsl(var(--status-normal))]",
                                            officer.status === "offline" && "text-muted-foreground"
                                        )} />
                                        <span className={cn(
                                            "data-mono font-medium",
                                            officer.status === "critical" && "text-destructive",
                                            officer.status === "offline" && "text-muted-foreground"
                                        )}>
                                            {officer.status === "offline" ? "—" : `${officer.heartRate} BPM`}
                                        </span>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <div className="flex items-center gap-2 text-sm">
                                        <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
                                        <span className="text-muted-foreground">{officer.location}</span>
                                    </div>
                                    <p className="text-xs text-muted-foreground/60 mt-0.5">{officer.lastUpdate}</p>
                                </TableCell>
                                <TableCell>
                                    <div className="flex items-center gap-2">
                                        <Clock className={cn(
                                            "w-4 h-4",
                                            officer.dutyHours > 12 && "text-[hsl(var(--status-warning))]",
                                            officer.status === "offline" && "text-muted-foreground"
                                        )} />
                                        <span className={cn(
                                            "data-mono",
                                            officer.dutyHours > 12 && "text-[hsl(var(--status-warning))]"
                                        )}>
                                            {officer.dutyHours}h
                                        </span>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <Button variant="ghost" size="icon" className="h-8 w-8">
                                        <MoreHorizontal className="w-4 h-4" />
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
};

export default OfficerStatusTableLive;
