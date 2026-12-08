import React, { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MapPin, RefreshCw, Calendar, Loader2 } from "lucide-react";
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import { useRouteHistoryQuery } from "@/lib/query";
import { OSM_ATTRIBUTION, OSM_MAX_ZOOM, OSM_TILE_URL } from "./tiles";
import "leaflet/dist/leaflet.css";

// Helper component to fit map bounds to the route
const MapFitBounds = ({ points }: { points: [number, number][] }) => {
  const map = useMap();
  useEffect(() => {
    if (points && points.length > 0) {
      const bounds = L.latLngBounds(points);
      map.fitBounds(bounds, { padding: [40, 40] });
    }
  }, [map, points]);
  return null;
};

// Helper component to fix leaflet size calculations inside a dialog
const MapResizer = () => {
  const map = useMap();
  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 300);
    return () => clearTimeout(timer);
  }, [map]);
  return null;
};

// Helper to calculate rotation angle for direction chevrons
const getAngle = (p1: [number, number], p2: [number, number]) => {
  const dy = p2[0] - p1[0];
  const dx = p2[1] - p1[1];
  let theta = Math.atan2(dy, dx);
  theta *= 180 / Math.PI;
  return theta;
};

interface OfficerRouteDialogProps {
  officer: {
    id: string;
    name: string;
    badgeId: string;
    station: string;
    status: string;
  } | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const OfficerRouteDialog = ({
  officer,
  open,
  onOpenChange,
}: OfficerRouteDialogProps) => {
  const [selectedDate, setSelectedDate] = useState(() => {
    return new Date().toISOString().split("T")[0];
  });

  const queryParams = useMemo(() => {
    return {
      memberId: officer?.id,
      date: selectedDate,
    };
  }, [officer?.id, selectedDate]);

  // Fetch route history. If on today's date, we enable 5-second polling for real-time tracking!
  const isToday = selectedDate === new Date().toISOString().split("T")[0];
  const routeQuery = useRouteHistoryQuery(queryParams, {
    enabled: open && !!officer,
    refetchIntervalMs: isToday ? 5000 : undefined,
  });

  const points = routeQuery.data ?? [];

  // Convert points to LatLngs for Leaflet
  const latlngs = useMemo(() => {
    return points
      .map((p) => [p.lat, p.lng] as [number, number])
      .filter((coord) => coord[0] !== 0 && coord[1] !== 0);
  }, [points]);

  // Start marker icon
  const startIcon = useMemo(() => {
    return L.divIcon({
      className: "start-marker",
      html: `<div style="background:#22c55e; width:12px; height:12px; border-radius:50%; border:2px solid white; box-shadow:0 0 5px rgba(0,0,0,0.3);"></div>`,
      iconSize: [12, 12],
      iconAnchor: [6, 6],
    });
  }, []);

  // End / Current marker icon with pulsing effect
  const endIcon = useMemo(() => {
    return L.divIcon({
      className: "end-marker",
      html: `
        <div style="position: relative; display: flex; align-items: center; justify-content: center; width: 30px; height: 30px;">
          <span style="position: absolute; display: inline-flex; height: 100%; width: 100%; border-radius: 50%; background-color: #ef4444; opacity: 0.6; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></span>
          <div style="position: relative; background:#ef4444; width:14px; height:14px; border-radius:50%; border:2px solid white; box-shadow:0 0 6px rgba(0,0,0,0.4);"></div>
        </div>
      `,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });
  }, []);

  // Direction chevron elements to place along the polyline
  const chevrons = useMemo(() => {
    if (latlngs.length < 2) return [];
    const elements = [];
    const step = Math.max(1, Math.floor(latlngs.length / 8)); // render up to 8 chevrons evenly spaced
    
    for (let i = 1; i < latlngs.length - 1; i += step) {
      const angle = getAngle(latlngs[i - 1], latlngs[i]);
      const chevronIcon = L.divIcon({
        className: "chevron-direction-marker",
        html: `
          <div style="transform: rotate(${angle}deg); color: #6f42c1; display: flex; align-items: center; justify-content: center;">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
              <path d="M5 12h14"></path>
              <path d="M12 5l7 7-7 7"></path>
            </svg>
          </div>
        `,
        iconSize: [10, 10],
        iconAnchor: [5, 5],
      });
      elements.push({ position: latlngs[i], icon: chevronIcon, key: i });
    }
    return elements;
  }, [latlngs]);

  if (!officer) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl h-[85vh] flex flex-col p-6 gap-4 border border-border">
        {/* CSS for Leaflet ping animation compatibility */}
        <style>{`
          @keyframes ping {
            0% { transform: scale(1); opacity: 0.8; }
            70%, 100% { transform: scale(2.2); opacity: 0; }
          }
        `}</style>

        <DialogHeader className="pb-2 border-b border-border flex flex-row items-center justify-between gap-4">
          <div className="space-y-1">
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <MapPin className="w-5 h-5 text-primary" />
              Live Fleet History: {officer.name}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Karmyogi {officer.badgeId} • {officer.station.replace(" Police Station", "")}
            </DialogDescription>
          </div>

          <div className="flex items-center gap-3 pr-6">
            {/* Date Picker */}
            <div className="flex items-center gap-2 bg-muted/50 rounded-lg p-1 border border-border">
              <Calendar className="w-4 h-4 text-muted-foreground ml-2" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="bg-transparent border-none text-sm font-medium focus:ring-0 focus:outline-none py-1 pr-2 cursor-pointer text-foreground dark:text-foreground"
              />
            </div>

            {/* Refresh / Polling indicator */}
            {isToday ? (
              <Badge variant="outline" className="gap-1 px-2 py-1 flex items-center bg-green-500/10 text-green-500 hover:bg-green-500/20 border-green-500/20">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                Live Ingest
              </Badge>
            ) : (
              <Badge variant="secondary" className="px-2 py-1">
                Historic Path
              </Badge>
            )}
          </div>
        </DialogHeader>

        {/* Map area */}
        <div className="flex-1 rounded-xl border border-border overflow-hidden relative min-h-[350px] bg-muted/10">
          {routeQuery.isLoading && (
            <div className="absolute inset-0 bg-background/60 backdrop-blur-[2px] z-[9999] flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-8 h-8 text-primary animate-spin" />
              <p className="text-sm font-medium text-muted-foreground">Loading route details...</p>
            </div>
          )}

          {latlngs.length === 0 && !routeQuery.isLoading ? (
            <div className="absolute inset-0 z-[999] flex flex-col items-center justify-center text-center p-6 bg-card">
              <MapPin className="w-12 h-12 text-muted-foreground/40 mb-3" />
              <h3 className="font-semibold text-lg">No movement data found</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                No active GPS coordinates recorded for {officer.name} on {selectedDate}.
              </p>
            </div>
          ) : (
            <MapContainer
              center={latlngs[latlngs.length - 1] || [21.1702, 72.8311]}
              zoom={14}
              className="h-full w-full"
            >
              <MapResizer />
              <MapFitBounds points={latlngs} />
              <TileLayer
                attribution={OSM_ATTRIBUTION}
                url={OSM_TILE_URL}
                maxZoom={OSM_MAX_ZOOM}
              />

              {latlngs.length > 0 && (
                <>
                  {/* Route Polyline */}
                  <Polyline
                    positions={latlngs}
                    pathOptions={{
                      color: "#6f42c1",
                      weight: 5,
                      opacity: 0.9,
                      lineJoin: "round",
                    }}
                  />

                  {/* Start Point Marker */}
                  <Marker
                    position={latlngs[0]}
                    icon={startIcon}
                  >
                    <Popup>
                      <div className="p-1 text-xs font-sans">
                        <strong className="text-green-600 block mb-1">Start Point</strong>
                        <span className="text-muted-foreground">Time: {points[0]?.recorded_at}</span>
                      </div>
                    </Popup>
                  </Marker>

                  {/* Direction Chevrons */}
                  {chevrons.map((c) => (
                    <Marker
                      key={c.key}
                      position={c.position}
                      icon={c.icon}
                      interactive={false}
                    />
                  ))}

                  {/* Current / End Marker */}
                  <Marker
                    position={latlngs[latlngs.length - 1]}
                    icon={endIcon}
                  >
                    <Popup>
                      <div className="p-1 text-xs font-sans">
                        <strong className="text-red-500 block mb-1">Current/End Location</strong>
                        <span className="text-muted-foreground">Last Update: {points[points.length - 1]?.recorded_at}</span>
                      </div>
                    </Popup>
                  </Marker>
                </>
              )}
            </MapContainer>
          )}
        </div>

        {/* Stats Footer bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-muted/40 p-3 rounded-lg border border-border">
          <div className="flex gap-4">
            <span className="text-muted-foreground">
              Total GPS Pins: <strong className="text-foreground">{points.length}</strong>
            </span>
            {points.length > 0 && (
              <>
                <span className="text-muted-foreground">
                  Start: <strong className="text-foreground">{points[0].recorded_at}</strong>
                </span>
                <span className="text-muted-foreground">
                  Last Ping: <strong className="text-foreground">{points[points.length - 1].recorded_at}</strong>
                </span>
              </>
            )}
          </div>
          
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void routeQuery.refetch()}
            disabled={routeQuery.isFetching}
            className="h-7 gap-1 text-[11px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${routeQuery.isFetching ? "animate-spin" : ""}`} />
            {routeQuery.isFetching ? "Syncing..." : "Sync Route"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
