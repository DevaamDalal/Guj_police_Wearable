import { useState, useMemo, useEffect } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polygon, useMap } from "react-leaflet";
import L from "leaflet";
import { OSM_ATTRIBUTION, OSM_MAX_ZOOM, OSM_TILE_URL } from "./tiles";
import {
  Filter,
  Search,
  Users,
  AlertTriangle,
  Heart,
  Thermometer,
  Battery,
  Phone,
  MapPin,
  Clock,
  RefreshCw
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { suratDistrictBoundary } from "@/data/suratMapConfig";
import { type OfficerDirectoryRecord } from "@/lib/api";
import { useLivePersonnel } from "@/hooks/useLivePersonnel";
import "leaflet/dist/leaflet.css";

// Fix Leaflet default marker icons
import icon from "leaflet/dist/images/marker-icon.png";
import iconShadow from "leaflet/dist/images/marker-shadow.png";

let DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});
L.Marker.prototype.options.icon = DefaultIcon;

// Custom marker icons
type Officer = OfficerDirectoryRecord & { position: [number, number] };

const createCustomIcon = (status: Officer["status"], isLastSeen: boolean) => {
  const colors = {
    normal: '#16A34A',
    warning: '#FACC15',
    critical: '#DC2626',
    offline: '#6B7280',
  };

  return L.divIcon({
    className: 'custom-marker',
    html: `
      <div style="
        width: 24px;
        height: 24px;
        background: ${colors[status]};
        border: 3px solid white;
        border-radius: 50%;
        box-shadow: 0 2px 8px rgba(0,0,0,0.4);
        opacity: ${isLastSeen ? '0.8' : '1'};
        outline: ${isLastSeen ? '2px dashed rgba(255,255,255,0.95)' : 'none'};
        outline-offset: ${isLastSeen ? '2px' : '0'};
        ${status === 'critical' ? 'animation: pulse 1.5s ease-in-out infinite;' : ''}
      "></div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
};

// Map center controller - uses useEffect to prevent infinite re-renders
const MapController = ({ center, zoom }: { center: [number, number]; zoom: number }) => {
  const map = useMap();

  useEffect(() => {
    map.setView(center, zoom);
  }, [map, center, zoom]);

  return null;
};

const LiveDistrictMap = () => {
  const officersQuery = useLivePersonnel({ transport: "polling", pollingIntervalMs: 3000 });
  const officers = useMemo<Officer[]>(
    () =>
      (officersQuery.officers ?? [])
        .filter(
          (officer) =>
            typeof officer.latitude === "number" &&
            typeof officer.longitude === "number" &&
            Number.isFinite(officer.latitude) &&
            Number.isFinite(officer.longitude),
        )
        .map((officer) => ({
          ...officer,
          position: [officer.latitude as number, officer.longitude as number] as [number, number],
        })),
    [officersQuery.officers],
  );

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [stationFilter, setStationFilter] = useState<string>("all");
  const [selectedOfficer, setSelectedOfficer] = useState<Officer | null>(null);
  const [mapCenter, setMapCenter] = useState<[number, number]>([21.1702, 72.8311]);
  const [mapZoom, setMapZoom] = useState(12);

  const refreshOfficers = async () => {
    try {
      setIsRefreshing(true);
      await officersQuery.refetch();
    } catch (error) {
      console.error("Failed to fetch officers", error);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (!selectedOfficer && officers.length > 0) {
      setMapCenter(officers[0].position);
    }
    setSelectedOfficer((prev) => (prev ? officers.find((officer) => officer.id === prev.id) || null : null));
  }, [officers, selectedOfficer]);

  // Filter officers
  const filteredOfficers = useMemo(() => {
    return officers.filter(officer => {
      const matchesSearch = officer.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        officer.badgeId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        officer.station.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus = statusFilter === "all" || officer.status === statusFilter;
      const matchesStation = stationFilter === "all" || officer.station === stationFilter;

      return matchesSearch && matchesStatus && matchesStation;
    });
  }, [officers, searchQuery, statusFilter, stationFilter]);

  const priorityOfficers = useMemo(() => {
    const critical = filteredOfficers
      .filter((officer) => officer.status === 'critical')
      .sort((a, b) => new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime());

    if (critical.length > 0) {
      return critical;
    }

    return filteredOfficers
      .filter((officer) => officer.status === 'warning')
      .sort((a, b) => new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime());
  }, [filteredOfficers]);

  // Stats
  const stats = useMemo(() => ({
    total: officers.length,
    normal: officers.filter(o => o.status === 'normal').length,
    warning: officers.filter(o => o.status === 'warning').length,
    critical: officers.filter(o => o.status === 'critical').length,
    offline: officers.filter(o => o.status === 'offline').length,
  }), [officers]);

  const centerOnOfficer = (officer: Officer) => {
    setSelectedOfficer(officer);
    setMapCenter(officer.position);
    setMapZoom(15);
  };

  const formatTime = (isoString: string) => {
    return new Date(isoString).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="h-full flex gap-4 animate-fade-in-up">
      {/* Filter Panel */}
      <Card className="w-80 shrink-0 flex flex-col">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Filter className="w-5 h-5" />
            Filters & Search
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 flex flex-col gap-4">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search officer, ID, station..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          {/* Status Filter */}
          <div className="space-y-2">
            <label className="text-sm font-medium">Status</label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger>
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses ({stats.total})</SelectItem>
                <SelectItem value="normal">Normal ({stats.normal})</SelectItem>
                <SelectItem value="warning">Warning ({stats.warning})</SelectItem>
                <SelectItem value="critical">Critical ({stats.critical})</SelectItem>
                <SelectItem value="offline">Offline ({stats.offline})</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Station Filter */}
          <div className="space-y-2">
            <label className="text-sm font-medium">Police Station</label>
            <Select value={stationFilter} onValueChange={setStationFilter}>
              <SelectTrigger>
                <SelectValue placeholder="All Stations" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Stations</SelectItem>
                {Array.from(new Set(officers.map((officer) => officer.station)))
                  .sort((a, b) => a.localeCompare(b))
                  .map((stationName) => (
                    <SelectItem key={stationName} value={stationName}>
                      {stationName.replace(' Police Station', '')}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-2 gap-2 mt-2">
            <div className="p-2 rounded-lg bg-status-normal/10 border border-status-normal/30">
              <div className="text-lg font-bold text-[hsl(var(--status-normal))]">{stats.normal}</div>
              <div className="text-xs text-muted-foreground">Normal</div>
            </div>
            <div className="p-2 rounded-lg bg-status-warning/10 border border-status-warning/30">
              <div className="text-lg font-bold text-[hsl(var(--status-warning))]">{stats.warning}</div>
              <div className="text-xs text-muted-foreground">Warning</div>
            </div>
            <div className="p-2 rounded-lg bg-status-critical/10 border border-status-critical/30">
              <div className="text-lg font-bold text-[hsl(var(--status-critical))]">{stats.critical}</div>
              <div className="text-xs text-muted-foreground">Critical</div>
            </div>
            <div className="p-2 rounded-lg bg-muted">
              <div className="text-lg font-bold text-muted-foreground">{stats.offline}</div>
              <div className="text-xs text-muted-foreground">Offline</div>
            </div>
          </div>

          {/* Critical Officers List */}
          <div className="flex-1 min-h-0">
            <label className="text-sm font-medium flex items-center gap-2 mb-2">
              <AlertTriangle className="w-4 h-4 text-destructive" />
              Priority Officers ({priorityOfficers.length})
            </label>
            <ScrollArea className="h-[200px]">
              <div className="space-y-2 pr-2">
                {priorityOfficers.map(officer => (
                  <button
                    key={officer.id}
                    onClick={() => centerOnOfficer(officer)}
                    className={`w-full p-2 rounded-lg text-left transition-colors ${officer.status === 'critical'
                      ? 'bg-destructive/10 border border-destructive/30 hover:bg-destructive/20'
                      : 'bg-status-warning/10 border border-status-warning/30 hover:bg-status-warning/20'
                      }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm truncate">{officer.name}</span>
                      <Badge variant={officer.status === 'critical' ? 'destructive' : 'outline'} className="text-xs">
                        {officer.status}
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground mt-1 flex items-center gap-2">
                      <Heart className="w-3 h-3" />
                      {officer.heartRate} BPM
                      <span className="mx-1">•</span>
                      SpO₂ {officer.spo2}%
                    </div>
                  </button>
                ))}
              </div>
            </ScrollArea>
          </div>

          {/* Refresh Button */}
          <Button variant="outline" className="w-full gap-2" onClick={() => void refreshOfficers()} disabled={isRefreshing}>
            <RefreshCw className="w-4 h-4" />
            {isRefreshing ? "Refreshing..." : "Refresh Data"}
          </Button>
        </CardContent>
      </Card>

      {/* Map Container */}
      <Card className="flex-1 overflow-hidden">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-primary" />
              Surat District - Live Officer Positions
            </CardTitle>
            <div className="flex items-center gap-2 text-sm">
              <div className="flex items-center gap-1">
                <Users className="w-4 h-4 text-muted-foreground" />
                <span className="font-medium">{filteredOfficers.length}</span>
                <span className="text-muted-foreground">visible</span>
              </div>
              <Badge variant="outline" className="gap-1">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                Live
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0 h-[calc(100%-60px)]">
          <style>{`
            @keyframes pulse {
              0%, 100% { transform: scale(1); opacity: 1; }
              50% { transform: scale(1.2); opacity: 0.8; }
            }
          `}</style>
          <MapContainer
            center={mapCenter}
            zoom={mapZoom}
            className="h-full w-full"
            style={{ background: 'hsl(var(--background))' }}
          >
            <MapController center={mapCenter} zoom={mapZoom} />
            <TileLayer
              attribution={OSM_ATTRIBUTION}
              url={OSM_TILE_URL}
              maxZoom={OSM_MAX_ZOOM}
            />

            {/* District Boundary */}
            <Polygon
              positions={suratDistrictBoundary.coordinates}
              pathOptions={{
                color: suratDistrictBoundary.color,
                weight: 2,
                fillOpacity: 0.05,
                dashArray: '5, 10'
              }}
            />

            {/* Officer Markers */}
            {filteredOfficers.map(officer => (
              <Marker
                key={officer.id}
                position={officer.position}
                icon={createCustomIcon(officer.status, officer.locationSource === 'last_seen')}
                eventHandlers={{
                  click: () => setSelectedOfficer(officer),
                }}
              >
                <Popup>
                  <div className="min-w-[200px] text-foreground">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold">{officer.name}</span>
                      <Badge
                        variant={
                          officer.status === 'critical' ? 'destructive' :
                            officer.status === 'warning' ? 'outline' : 'secondary'
                        }
                      >
                        {officer.status}
                      </Badge>
                    </div>
                    <div className="text-sm text-muted-foreground mb-2">
                      {officer.rank} • {officer.badgeId}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div className="flex items-center gap-1">
                        <Heart className="w-3 h-3 text-destructive" />
                        {officer.heartRate} BPM
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="text-primary">SpO₂</span>
                        {officer.spo2}%
                      </div>
                      <div className="flex items-center gap-1">
                        <Thermometer className="w-3 h-3 text-orange-500" />
                        {officer.temperature}°C
                      </div>
                      <div className="flex items-center gap-1">
                        <Battery className="w-3 h-3" />
                        {officer.batteryLevel}%
                      </div>
                    </div>
                    <div className="mt-2 pt-2 border-t border-border text-xs text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {officer.station}
                      </div>
                      <div className="flex items-center gap-1 mt-1">
                        <Clock className="w-3 h-3" />
                        {officer.locationSource === 'last_seen' ? 'Last seen' : 'Updated'}: {formatTime(officer.lastUpdated)}
                      </div>
                    </div>
                    <Button size="sm" className="w-full mt-2 gap-1">
                      <Phone className="w-3 h-3" />
                      Contact Officer
                    </Button>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </CardContent>
      </Card>

      {/* Selected Officer Panel */}
      {selectedOfficer && (
        <Card className="w-72 shrink-0">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Officer Details</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setSelectedOfficer(null)}>
                ✕
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <div className={`w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold ${selectedOfficer.status === 'critical' ? 'bg-destructive text-white' :
                selectedOfficer.status === 'warning' ? 'bg-[hsl(var(--status-warning))] text-black' :
                  selectedOfficer.status === 'offline' ? 'bg-muted-foreground text-white' : 'bg-[hsl(var(--status-normal))] text-white'
                }`}>
                {selectedOfficer.name.split(' ').map(n => n[0]).join('')}
              </div>
              <div>
                <div className="font-bold">{selectedOfficer.name}</div>
                <div className="text-sm text-muted-foreground">{selectedOfficer.rank}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-2 rounded-lg bg-muted">
                <div className="text-xs text-muted-foreground">Heart Rate</div>
                <div className="font-mono font-bold text-lg">{selectedOfficer.heartRate}</div>
              </div>
              <div className="p-2 rounded-lg bg-muted">
                <div className="text-xs text-muted-foreground">SpO₂</div>
                <div className="font-mono font-bold text-lg">{selectedOfficer.spo2}%</div>
              </div>
              <div className="p-2 rounded-lg bg-muted">
                <div className="text-xs text-muted-foreground">Temperature</div>
                <div className="font-mono font-bold text-lg">{selectedOfficer.temperature}°C</div>
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">ID</span>
                <span className="font-mono">{selectedOfficer.badgeId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Device</span>
                <span className="font-mono">{selectedOfficer.deviceId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Station</span>
                <span>{selectedOfficer.station.replace(' Police Station', '')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Blood Group</span>
                <span className="font-bold text-destructive">{selectedOfficer.bloodGroup}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Age</span>
                <span>{selectedOfficer.age} years</span>
              </div>
            </div>

            <div className="space-y-2">
              <Button className="w-full gap-2" variant="default">
                <Phone className="w-4 h-4" />
                Call Officer
              </Button>
              <Button className="w-full gap-2" variant="outline">
                <AlertTriangle className="w-4 h-4" />
                Send Alert
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default LiveDistrictMap;
