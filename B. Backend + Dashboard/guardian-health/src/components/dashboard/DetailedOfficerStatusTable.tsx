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
import { useState } from "react";
import { OfficerRouteDialog } from "@/components/map/OfficerRouteDialog";

type HealthStatus = "normal" | "warning" | "critical" | "offline";

interface Officer {
  id: string;
  name: string;
  badge: string;
  station: string;
  status: HealthStatus;
  heartRate: number;
  location: string;
  lastUpdate: string;
  dutyHours: number;
}

interface DetailedOfficerStatusTableProps {
  officers?: Officer[];
}

const statusConfig = {
  normal: { label: "Normal", badgeClass: "bg-success/20 text-success border-success/30" },
  warning: { label: "Warning", badgeClass: "bg-warning/20 text-warning border-warning/30" },
  critical: { label: "Critical", badgeClass: "bg-destructive/20 text-destructive border-destructive/30" },
  offline: { label: "Offline", badgeClass: "bg-muted text-muted-foreground border-muted" },
};

const DetailedOfficerStatusTable = ({ officers }: DetailedOfficerStatusTableProps) => {
  const displayOfficers = officers && officers.length > 0 ? officers : [];
  const [selectedMapOfficer, setSelectedMapOfficer] = useState<any | null>(null);

  return (
    <div className="bg-card rounded-lg border border-border overflow-hidden flex flex-col h-full">
      <div className="p-4 border-b border-border flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-foreground">Personnel Status Monitor</h3>
          <p className="text-sm text-muted-foreground">Real-time health and location tracking</p>
        </div>
        <Button variant="outline" size="sm">
          View All
        </Button>
      </div>

      <div className="flex-1 overflow-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-border hover:bg-transparent">
              <TableHead className="text-xs font-semibold text-muted-foreground">Name</TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground">Status</TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground text-right">Heart Rate</TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground">Location</TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground text-center">Last Update</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {displayOfficers.length === 0 && (
              <TableRow className="border-b border-border hover:bg-transparent">
                <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                  No officers available in the current scope
                </TableCell>
              </TableRow>
            )}
            {displayOfficers.map((officer) => (
              <TableRow
                key={officer.id}
                className={cn(
                  "border-b border-border hover:bg-secondary/50 transition-colors",
                  officer.status === "critical" && "bg-destructive/5",
                  officer.status === "offline" && "bg-muted/20"
                )}
              >
                <TableCell className="py-3">
                  <div>
                    <p className="text-sm font-medium text-foreground">{officer.name}</p>
                    <p className="text-xs text-muted-foreground">Karmyogi {officer.badge}</p>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={cn("border", statusConfig[officer.status].badgeClass)}>
                    {statusConfig[officer.status].label}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  {officer.status !== "offline" ? (
                    <div className="flex items-center justify-end gap-1">
                      <Activity className={cn(
                        "w-4 h-4",
                        officer.heartRate > 100 ? "text-destructive" : "text-success"
                      )} />
                      <span className={cn(
                        "text-sm font-mono font-semibold",
                        officer.heartRate > 100 ? "text-destructive" : "text-foreground"
                      )}>
                        {officer.heartRate} BPM
                      </span>
                    </div>
                  ) : (
                    <span className="text-sm text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      setSelectedMapOfficer({
                        id: officer.id,
                        name: officer.name,
                        badgeId: officer.badge,
                        station: officer.station,
                        status: officer.status,
                      });
                    }}
                    className="flex items-center gap-1 text-sm text-primary hover:text-primary/85 transition-colors hover:underline"
                    title="Track Officer Route"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    {officer.location.replace(" Police Station", "")}
                  </button>
                </TableCell>
                <TableCell className="text-center">
                  <span className="text-xs text-muted-foreground">{officer.lastUpdate}</span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <OfficerRouteDialog
        officer={selectedMapOfficer}
        open={!!selectedMapOfficer}
        onOpenChange={(open) => !open && setSelectedMapOfficer(null)}
      />
    </div>
  );
};

export default DetailedOfficerStatusTable;
