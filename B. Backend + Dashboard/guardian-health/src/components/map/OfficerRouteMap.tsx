/**
 * OfficerRouteMap — embeddable version of the route map (no dialog wrapper).
 * Reuses all Leaflet logic from OfficerRouteDialog.
 */
import React, { useState, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MapPin, RefreshCw, Calendar, Loader2 } from "lucide-react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  Popup,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import { useRouteHistoryQuery } from "@/lib/query";
import { OSM_ATTRIBUTION, OSM_MAX_ZOOM, OSM_TILE_URL } from "./tiles";
import "leaflet/dist/leaflet.css";

// ── Helpers (copied from OfficerRouteDialog to avoid coupling) ───────────────

const MapFitBounds = ({ points }: { points: [number, number][] }) => {
  const map = useMap();
  useEffect(() => {
    if (points.length > 0) {
      map.fitBounds(points, { padding: [40, 40], maxZoom: 16 });
    }
  }, [map, points]);
  return null;
};

const MapResizer = () => {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 300);
    return () => clearTimeout(t);
  }, [map]);
  return null;
};

const getAngle = (p1: [number, number], p2: [number, number]) => {
  const dy = p2[0] - p1[0];
  const dx = p2[1] - p1[1];
  return (Math.atan2(dy, dx) * 180) / Math.PI;
};

// ── Props ────────────────────────────────────────────────────────────────────

export interface OfficerRouteMapProps {
  officerId: string;
  officerName: string;
  className?: string;
}

// ── Component ────────────────────────────────────────────────────────────────

export const OfficerRouteMap: React.FC<OfficerRouteMapProps> = ({
  officerId,
  officerName,
  className,
}) => {
  const [selectedDate, setSelectedDate] = useState(
    () => new Date().toISOString().split("T")[0]
  );

  const isToday = selectedDate === new Date().toISOString().split("T")[0];

  const routeQuery = useRouteHistoryQuery(
    { memberId: officerId, date: selectedDate },
    { enabled: true, refetchIntervalMs: isToday ? 5000 : undefined }
  );

  const points = routeQuery.data ?? [];

  const latlngs = useMemo(
    () =>
      points
        .map((p) => [p.lat, p.lng] as [number, number])
        .filter((c) => c[0] !== 0 && c[1] !== 0),
    [points]
  );

  const startIcon = useMemo(
    () =>
      L.divIcon({
        className: "start-marker",
        html: `<div style="background:#22c55e;width:12px;height:12px;border-radius:50%;border:2px solid white;box-shadow:0 0 5px rgba(0,0,0,0.3);"></div>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6],
      }),
    []
  );

  const endIcon = useMemo(
    () =>
      L.divIcon({
        className: "end-marker",
        html: `
          <div style="position:relative;display:flex;align-items:center;justify-content:center;width:30px;height:30px;">
            <span style="position:absolute;display:inline-flex;height:100%;width:100%;border-radius:50%;background-color:#ef4444;opacity:0.6;animation:ping 1.5s cubic-bezier(0,0,0.2,1) infinite;"></span>
            <div style="position:relative;background:#ef4444;width:14px;height:14px;border-radius:50%;border:2px solid white;box-shadow:0 0 6px rgba(0,0,0,0.4);"></div>
          </div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      }),
    []
  );

  const chevrons = useMemo(() => {
    if (latlngs.length < 2) return [];
    const elements: { position: [number, number]; icon: L.DivIcon; key: number }[] = [];
    const step = Math.max(1, Math.floor(latlngs.length / 8));
    for (let i = 1; i < latlngs.length - 1; i += step) {
      const angle = getAngle(latlngs[i - 1], latlngs[i]);
      elements.push({
        position: latlngs[i],
        key: i,
        icon: L.divIcon({
          className: "chevron-direction-marker",
          html: `<div style="transform:rotate(${angle}deg);color:#6f42c1;display:flex;align-items:center;justify-content:center;"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5l7 7-7 7"/></svg></div>`,
          iconSize: [10, 10],
          iconAnchor: [5, 5],
        }),
      });
    }
    return elements;
  }, [latlngs]);

  return (
    <div className={className}>
      {/* CSS for Leaflet ping animation */}
      <style>{`
        @keyframes ping {
          0% { transform: scale(1); opacity: 0.8; }
          70%, 100% { transform: scale(2.2); opacity: 0; }
        }
      `}</style>

      {/* Controls bar */}
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <MapPin className="w-4 h-4 text-primary" />
          Patrol Route — {officerName}
        </div>
        <div className="flex items-center gap-2">
          {/* Date picker */}
          <div className="flex items-center gap-2 bg-muted/50 rounded-lg px-3 py-1.5 border border-border">
            <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="bg-transparent border-none text-sm font-medium focus:ring-0 focus:outline-none cursor-pointer text-foreground"
            />
          </div>

          {isToday ? (
            <Badge
              variant="outline"
              className="gap-1 px-2 py-1 bg-green-500/10 text-green-500 border-green-500/20"
            >
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              Live
            </Badge>
          ) : (
            <Badge variant="secondary" className="px-2 py-1">
              Historic
            </Badge>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={() => void routeQuery.refetch()}
            disabled={routeQuery.isFetching}
            className="h-7 gap-1 text-xs"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${routeQuery.isFetching ? "animate-spin" : ""}`}
            />
            {routeQuery.isFetching ? "Syncing…" : "Sync"}
          </Button>
        </div>
      </div>

      {/* Map container */}
      <div className="relative rounded-xl border border-border overflow-hidden bg-muted/10 h-[420px]">
        {routeQuery.isLoading && (
          <div className="absolute inset-0 bg-background/60 backdrop-blur-[2px] z-[9999] flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
            <p className="text-sm text-muted-foreground">Loading route…</p>
          </div>
        )}

        {latlngs.length === 0 && !routeQuery.isLoading ? (
          <div className="absolute inset-0 z-[999] flex flex-col items-center justify-center text-center p-6">
            <MapPin className="w-10 h-10 text-muted-foreground/40 mb-3" />
            <h4 className="font-semibold">No movement data</h4>
            <p className="text-sm text-muted-foreground mt-1 max-w-xs">
              No GPS coordinates recorded for {officerName} on {selectedDate}.
            </p>
          </div>
        ) : (
          <MapContainer
            center={latlngs[latlngs.length - 1] ?? [21.1702, 72.8311]}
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
                <Polyline
                  positions={latlngs}
                  pathOptions={{
                    color: "#6f42c1",
                    weight: 5,
                    opacity: 0.9,
                    lineJoin: "round",
                  }}
                />

                <Marker position={latlngs[0]} icon={startIcon}>
                  <Popup>
                    <div className="p-1 text-xs font-sans">
                      <strong className="text-green-600 block mb-1">Start Point</strong>
                      <span className="text-muted-foreground">
                        {points[0]?.recorded_at}
                      </span>
                    </div>
                  </Popup>
                </Marker>

                {chevrons.map((c) => (
                  <Marker
                    key={c.key}
                    position={c.position}
                    icon={c.icon}
                    interactive={false}
                  />
                ))}

                <Marker position={latlngs[latlngs.length - 1]} icon={endIcon}>
                  <Popup>
                    <div className="p-1 text-xs font-sans">
                      <strong className="text-red-500 block mb-1">
                        Current / Last Known
                      </strong>
                      <span className="text-muted-foreground">
                        {points[points.length - 1]?.recorded_at}
                      </span>
                    </div>
                  </Popup>
                </Marker>
              </>
            )}
          </MapContainer>
        )}
      </div>

      {/* Stats footer */}
      {points.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
          <span>
            GPS Pins: <strong className="text-foreground">{points.length}</strong>
          </span>
          <span>
            Start: <strong className="text-foreground">{points[0].recorded_at}</strong>
          </span>
          <span>
            Last ping:{" "}
            <strong className="text-foreground">
              {points[points.length - 1].recorded_at}
            </strong>
          </span>
        </div>
      )}
    </div>
  );
};
