import * as React from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { DeliveryTrip, GpsLocation, Truck } from '@/types/pos';
import { getGpsStatus } from '@/lib/domain';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Navigation } from 'lucide-react';

interface TruckGpsMapProps {
  truck: Truck;
  gpsHistory: GpsLocation[];
  activeTrip?: DeliveryTrip;
  onSimulateMove: () => void;
  onSimulateStale: (minutesAgo: number) => void;
}

export function TruckGpsMap({
  truck,
  gpsHistory,
  activeTrip,
  onSimulateMove,
  onSimulateStale,
}: TruckGpsMapProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<L.Map | null>(null);
  const layerGroupRef = React.useRef<L.LayerGroup | null>(null);

  const latest = gpsHistory[gpsHistory.length - 1];
  const gpsState = getGpsStatus(latest);

  React.useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const centerLat = latest?.lat ?? 14.5995;
    const centerLng = latest?.lng ?? 121.0554;

    const map = L.map(containerRef.current, {
      center: [centerLat, centerLng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const pathPoints: L.LatLngExpression[] = gpsHistory.map((g) => [g.lat, g.lng]);

    if (latest) {
      const dotColor =
        gpsState.status === 'online'
          ? '#10B981'
          : gpsState.status === 'stale'
          ? '#F59E0B'
          : '#EF4444';

      const truckIcon = L.divIcon({
        className: 'fi-truck-marker',
        html: `<div style="background:#073972;color:#fff;padding:4px 8px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.25);display:inline-flex;align-items:center;gap:5px;">
          <span style="width:8px;height:8px;border-radius:50%;background:${dotColor};display:inline-block;"></span>
          ${truck.plateNumber}
        </div>`,
        iconSize: [96, 28],
        iconAnchor: [48, 14],
      });

      L.marker([latest.lat, latest.lng], { icon: truckIcon })
        .bindPopup(
          `<strong>${truck.label} (${truck.plateNumber})</strong><br/>${latest.headingLabel}<br/>Speed: ${latest.speedKph} km/h<br/>Updated: ${new Date(
            latest.timestamp
          ).toLocaleTimeString()}`
        )
        .addTo(group);

      map.panTo([latest.lat, latest.lng], { animate: true });
    }

    if (activeTrip) {
      const destIcon = L.divIcon({
        className: 'fi-dest-marker',
        html: `<div style="background:#06B2BC;color:#fff;padding:3px 8px;border-radius:8px;font-size:11px;font-weight:600;white-space:nowrap;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.2);">
          Dest: ${activeTrip.destinationName}
        </div>`,
        iconSize: [140, 26],
        iconAnchor: [70, 13],
      });

      L.marker([activeTrip.destinationLat, activeTrip.destinationLng], { icon: destIcon }).addTo(
        group
      );

      if (latest) {
        L.polyline(
          [
            ...pathPoints,
            [activeTrip.destinationLat, activeTrip.destinationLng],
          ],
          { color: '#0684C6', weight: 3, dashArray: '6 6', opacity: 0.85 }
        ).addTo(group);
      }
    } else if (pathPoints.length > 1) {
      L.polyline(pathPoints, { color: '#073972', weight: 3 }).addTo(group);
    }
  }, [gpsHistory, latest, activeTrip, truck, gpsState.status]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={
              gpsState.status === 'online'
                ? 'success'
                : gpsState.status === 'stale'
                ? 'warning'
                : 'destructive'
            }
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                gpsState.status === 'online'
                  ? 'bg-emerald-500'
                  : gpsState.status === 'stale'
                  ? 'bg-amber-500'
                  : 'bg-red-500'
              }`}
            />
            {gpsState.label}
          </Badge>
          {latest && (
            <span className="text-xs text-muted-foreground">
              {latest.headingLabel} · {latest.speedKph} km/h · ({latest.lat.toFixed(4)},{' '}
              {latest.lng.toFixed(4)})
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="outline" onClick={onSimulateMove}>
            <Navigation className="h-3.5 w-3.5" />
            Simulate GPS Ping
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onSimulateStale(15)}>
            Test Stale
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onSimulateStale(45)}>
            Test Offline
          </Button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="h-[340px] w-full rounded-xl border border-border overflow-hidden z-0"
      />
    </div>
  );
}
