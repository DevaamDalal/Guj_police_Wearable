import { useState, useMemo, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Users,
  Search,
  Filter,
  Download,
  Heart,
  Thermometer,
  Battery,
  MapPin,
  Phone,
  Shield,
  Calendar,
  Activity,
  ChevronRight,
  Mail,
  Droplet,
  UserPlus,
  Archive,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { api, type OfficerDirectoryRecord } from "@/lib/api";
import { queryKeys } from "@/lib/query";
import { toast } from "@/hooks/use-toast";
import { useLivePersonnel } from "@/hooks/useLivePersonnel";
import { CreateUserForm } from "@/components/users/CreateUserForm";
import { OfficerRouteDialog } from "@/components/map/OfficerRouteDialog";

const OfficersDirectory = () => {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [stationFilter, setStationFilter] = useState("all");
  const [rankFilter, setRankFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedOfficer, setSelectedOfficer] = useState<OfficerDirectoryRecord | null>(null);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [mapDialogOpen, setMapDialogOpen] = useState(false);
  const officersQuery = useLivePersonnel({ transport: "polling", pollingIntervalMs: 3000 });

  const removeOfficer = async (id: string) => {
    const removeFn = (api.users as { remove?: (userId: string) => Promise<{ ok: boolean }> }).remove;
    if (removeFn) {
      return removeFn(id);
    }

    const response = await fetch(`/api/users/${encodeURIComponent(id)}`, {
      method: "DELETE",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({ error: "Failed to archive officer" }));
      throw new Error(data.error || "Failed to archive officer");
    }

    return response.json() as Promise<{ ok: boolean }>;
  };

  const archiveOfficerMutation = useMutation({ mutationFn: removeOfficer });

  const officersList = officersQuery.officers ?? [];
  const isLoading = officersQuery.isLoading;

  useEffect(() => {
    setSelectedOfficer((prev) =>
      prev ? officersList.find((officer) => officer.id === prev.id) || null : officersList[0] || null,
    );
  }, [officersList]);

  const ranks = [...new Set(officersList.map(o => o.rank))];
  const stations = [...new Set(officersList.map((officer) => officer.station))].sort((a, b) => a.localeCompare(b));

  const filteredOfficers = useMemo(() => {
    const statusPriority: Record<OfficerDirectoryRecord['status'], number> = {
      critical: 0,
      warning: 1,
      normal: 2,
      offline: 3,
    };

    return officersList.filter(officer => {
      const matchesSearch =
        officer.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (officer.badgeId || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (officer.deviceId ?? "").toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStation = stationFilter === "all" || officer.station === stationFilter;
      const matchesRank = rankFilter === "all" || officer.rank === rankFilter;
      const matchesStatus = statusFilter === "all" || officer.status === statusFilter;

      return matchesSearch && matchesStation && matchesRank && matchesStatus;
    }).sort((a, b) => {
      const byStatus = statusPriority[a.status] - statusPriority[b.status];
      if (byStatus !== 0) return byStatus;
      return a.name.localeCompare(b.name);
    });
  }, [searchQuery, stationFilter, rankFilter, statusFilter, officersList]);

  const stats = {
    total: officersList.length,
    onDuty: officersList.filter(o => o.isOnDuty).length,
    avgHeartRate: Math.round(
      officersList.reduce((sum, o) => sum + o.heartRate, 0) /
      Math.max(1, officersList.filter(o => o.heartRate > 0).length),
    ),
    criticalCount: officersList.filter(o => o.status === 'critical').length,
  };

  const handleArchiveOfficer = async () => {
    if (!selectedOfficer) return;

    try {
      await archiveOfficerMutation.mutateAsync(selectedOfficer.id);
      toast({
        title: "Officer archived",
        description: `${selectedOfficer.name} has been archived and can no longer log in.`,
      });
      setArchiveDialogOpen(false);
      setSelectedOfficer(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.users.officers() });
      await queryClient.invalidateQueries({ queryKey: queryKeys.personnel.officers });
    } catch (error) {
      toast({
        title: "Failed to archive officer",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const getStatusBadge = (status: OfficerDirectoryRecord["status"]) => {
    const variants: Record<
      OfficerDirectoryRecord["status"],
      "default" | "secondary" | "destructive" | "outline"
    > = {
      normal: "default",
      warning: "outline",
      critical: "destructive",
      offline: "secondary",
    };

    return (
      <Badge variant={variants[status]}>
        {status.toUpperCase()}
      </Badge>
    );
  };

  return (
    <div className="h-full flex flex-col gap-4 animate-fade-in-up">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Users className="w-6 h-6 text-primary" />
            Officers Directory
          </h2>
          <p className="text-muted-foreground">Complete roster with health profiles, device assignments, and contact information</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <UserPlus className="w-4 h-4" />
                Add Officer
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Add New Officer</DialogTitle>
                <DialogDescription>Create an officer account using the standard user onboarding form.</DialogDescription>
              </DialogHeader>
              <CreateUserForm
                mode="embedded"
                submitLabel="Add Officer"
                onCancel={() => setAddDialogOpen(false)}
                onSuccess={async () => {
                  setAddDialogOpen(false);
                  await queryClient.invalidateQueries({ queryKey: queryKeys.personnel.officers });
                }}
                className="py-4"
              />
            </DialogContent>
          </Dialog>
          <Button variant="outline" className="gap-2">
            <Download className="w-4 h-4" />
            Export
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-4 gap-4">
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Officers</p>
                <p className="text-2xl font-bold font-mono">{stats.total}</p>
              </div>
              <Users className="w-8 h-8 text-primary opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Currently On Duty</p>
                <p className="text-2xl font-bold font-mono text-[hsl(var(--status-normal))]">{stats.onDuty}</p>
              </div>
              <Shield className="w-8 h-8 text-[hsl(var(--status-normal))] opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Avg Heart Rate</p>
                <p className="text-2xl font-bold font-mono">{stats.avgHeartRate} <span className="text-sm font-normal">BPM</span></p>
              </div>
              <Heart className="w-8 h-8 text-destructive opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Critical Status</p>
                <p className="text-2xl font-bold font-mono text-destructive">{stats.criticalCount}</p>
              </div>
              <Activity className="w-8 h-8 text-destructive opacity-50" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="py-3">
          <div className="flex items-center gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, ID, or device..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={stationFilter} onValueChange={setStationFilter}>
              <SelectTrigger className="w-48">
                <SelectValue placeholder="Police Station" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Stations</SelectItem>
                {stations.map(station => (
                  <SelectItem key={station} value={station}>
                    {station.replace(' Police Station', '')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={rankFilter} onValueChange={setRankFilter}>
              <SelectTrigger className="w-36">
                <SelectValue placeholder="Rank" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Ranks</SelectItem>
                {ranks.map(rank => (
                  <SelectItem key={rank} value={rank}>{rank}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-36">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="normal">Normal</SelectItem>
                <SelectItem value="warning">Warning</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
                <SelectItem value="offline">Offline</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" className="gap-2">
              <Filter className="w-4 h-4" />
              Advanced
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Main Content */}
      <div className="flex-1 flex gap-4 min-h-0">
        {/* Officers Table */}
        <Card className="flex-1 flex flex-col">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Showing {filteredOfficers.length} of {officersList.length} officers{isLoading ? " (loading...)" : ""}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 min-h-0">
            <ScrollArea className="h-full">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Officer</TableHead>
                    <TableHead>Station</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Vitals</TableHead>
                    <TableHead>Device</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredOfficers.map(officer => (
                    <TableRow
                      key={officer.userId ?? officer.id}
                      className={`cursor-pointer ${selectedOfficer?.id === officer.id ? 'bg-muted' : ''}`}
                      onClick={() => setSelectedOfficer(officer)}
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${officer.status === 'critical' ? 'bg-destructive text-white' :
                            officer.status === 'warning' ? 'bg-[hsl(var(--status-warning))] text-black' :
                              officer.status === 'offline' ? 'bg-muted-foreground text-white' :
                                'bg-[hsl(var(--status-normal))] text-white'
                            }`}>
                            {(officer.name || '?').split(' ').map(n => n[0]).join('')}
                          </div>
                          <div>
                            <div className="font-medium">{officer.name}</div>
                            {officer.isPendingSetup ? (
                              <div className="text-xs text-[hsl(var(--status-warning))]">
                                Invite sent • awaiting account setup
                              </div>
                            ) : (
                              <div className="text-xs text-muted-foreground">
                                {officer.rank} • {officer.badgeId}
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">
                        {(officer.station ?? "").replace(' Police Station', '')}
                      </TableCell>
                      <TableCell>
                        {getStatusBadge(officer.status)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3 text-sm font-mono">
                          <span className="flex items-center gap-1">
                            <Heart className="w-3 h-3 text-destructive" />
                            {officer.heartRate || '--'}
                          </span>
                          <span>
                            {officer.spo2 || '--'}%
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2 text-xs">
                          <Battery className={`w-4 h-4 ${officer.batteryLevel > 50 ? 'text-green-500' :
                            officer.batteryLevel > 20 ? 'text-yellow-500' :
                              'text-red-500'
                            }`} />
                          {officer.batteryLevel}%
                        </div>
                      </TableCell>
                      <TableCell>
                        <ChevronRight className="w-4 h-4 text-muted-foreground" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Officer Detail Panel */}
        <Card className="w-80 shrink-0 flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              {selectedOfficer ? 'Officer Profile' : 'Select an Officer'}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-auto">
            {selectedOfficer ? (
              <div className="space-y-6">
                {/* Profile Header */}
                <div className="text-center">
                  <div className={`w-20 h-20 mx-auto rounded-full flex items-center justify-center text-2xl font-bold mb-3 ${selectedOfficer.status === 'critical' ? 'bg-destructive text-white' :
                    selectedOfficer.status === 'warning' ? 'bg-[hsl(var(--status-warning))] text-black' :
                      'bg-[hsl(var(--status-normal))] text-white'
                    }`}>
                    {selectedOfficer.name.split(' ').map(n => n[0]).join('')}
                  </div>
                  <h3 className="font-bold text-lg">{selectedOfficer.name}</h3>
                  <p className="text-muted-foreground">{selectedOfficer.rank}</p>
                  {getStatusBadge(selectedOfficer.status)}
                </div>

                {/* Vitals */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-muted text-center">
                    <Heart className="w-5 h-5 mx-auto mb-1 text-destructive" />
                    <div className="font-mono font-bold text-xl">{selectedOfficer.heartRate}</div>
                    <div className="text-xs text-muted-foreground">BPM</div>
                  </div>
                  <div className="p-3 rounded-lg bg-muted text-center">
                    <Activity className="w-5 h-5 mx-auto mb-1 text-primary" />
                    <div className="font-mono font-bold text-xl">{selectedOfficer.spo2}%</div>
                    <div className="text-xs text-muted-foreground">SpO₂</div>
                  </div>
                  <div className="p-3 rounded-lg bg-muted text-center">
                    <Thermometer className="w-5 h-5 mx-auto mb-1 text-orange-500" />
                    <div className="font-mono font-bold text-xl">{selectedOfficer.temperature}°</div>
                    <div className="text-xs text-muted-foreground">Temp</div>
                  </div>
                  <div className="p-3 rounded-lg bg-muted text-center">
                    <Activity className="w-5 h-5 mx-auto mb-1 text-yellow-500" />
                    <div className="font-mono font-bold text-xl">{selectedOfficer.stressLevel}/10</div>
                    <div className="text-xs text-muted-foreground">Stress</div>
                  </div>
                </div>

                {/* Details */}
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground flex items-center gap-2">
                      <Shield className="w-4 h-4" /> ID
                    </span>
                    <span className="font-mono">{selectedOfficer.badgeId}</span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground flex items-center gap-2">
                      <MapPin className="w-4 h-4" /> Station
                    </span>
                    <span className="text-right text-xs">{selectedOfficer.station.replace(' Police Station', '')}</span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground flex items-center gap-2">
                      <Calendar className="w-4 h-4" /> Age
                    </span>
                    <span>{selectedOfficer.age ?? "--"} years</span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground flex items-center gap-2">
                      <Droplet className="w-4 h-4" /> Blood Group
                    </span>
                    <span className="font-bold text-destructive">{selectedOfficer.bloodGroup}</span>
                  </div>
                  {selectedOfficer.height && (
                    <div className="flex items-center justify-between py-2 border-b border-border">
                      <span className="text-muted-foreground flex items-center gap-2">
                        📏 Height
                      </span>
                      <span>{selectedOfficer.height} cm</span>
                    </div>
                  )}
                  {selectedOfficer.weight && (
                    <div className="flex items-center justify-between py-2 border-b border-border">
                      <span className="text-muted-foreground flex items-center gap-2">
                        ⚖️ Weight
                      </span>
                      <span>{selectedOfficer.weight} kg</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground flex items-center gap-2">
                      <Battery className="w-4 h-4" /> Device
                    </span>
                    <span className="font-mono text-xs">{selectedOfficer.deviceId}</span>
                  </div>
                </div>

                {/* Contact */}
                <div className="space-y-2">
                  <h4 className="font-medium text-sm">Contact Information</h4>
                  <div className="p-3 rounded-lg bg-muted space-y-2 text-sm">
                    <div className="flex items-center gap-2">
                      <Phone className="w-4 h-4 text-muted-foreground" />
                      {selectedOfficer.contact}
                    </div>
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-muted-foreground" />
                      {selectedOfficer.name.toLowerCase().replace(/\s+/g, '.')}@police.guj.gov.in
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm">
                    <div className="font-medium text-destructive text-xs mb-1">Emergency Contact</div>
                    {selectedOfficer.emergencyContact}
                  </div>
                </div>

                {/* Actions */}
                <div className="space-y-2">
                  <Button className="w-full gap-2">
                    <Phone className="w-4 h-4" />
                    Call Officer
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full gap-2"
                    onClick={() => setMapDialogOpen(true)}
                  >
                    <MapPin className="w-4 h-4" />
                    View on Map
                  </Button>
                  <Button
                    variant="destructive"
                    className="w-full gap-2"
                    onClick={() => setArchiveDialogOpen(true)}
                    disabled={archiveOfficerMutation.isPending}
                  >
                    <Archive className="w-4 h-4" />
                    {archiveOfficerMutation.isPending ? "Archiving..." : "Archive Officer"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="h-full flex items-center justify-center text-center text-muted-foreground">
                <div>
                  <Users className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>Select an officer from the table to view their complete profile</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div >

      <AlertDialog open={archiveDialogOpen} onOpenChange={setArchiveDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive officer account?</AlertDialogTitle>
            <AlertDialogDescription>
              {selectedOfficer
                ? `${selectedOfficer.name} will be removed from active officer lists and will not be able to log in.`
                : "This account will be archived."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={archiveOfficerMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void handleArchiveOfficer();
              }}
              disabled={archiveOfficerMutation.isPending}
            >
              {archiveOfficerMutation.isPending ? "Archiving..." : "Archive"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {selectedOfficer && (
        <OfficerRouteDialog
          officer={selectedOfficer}
          open={mapDialogOpen}
          onOpenChange={setMapDialogOpen}
        />
      )}
    </div >
  );
};

export default OfficersDirectory;
