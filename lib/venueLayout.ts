import { ROUTE_NODES } from "./logic.js";

interface RouteNode {
  id: string;
  label: string;
  x: number;
  y: number;
}

const NODES: RouteNode[] = ROUTE_NODES;

import { VENUE_FOOTPRINT_METERS } from "./constants";

// Real stadium footprints run roughly 200-250m across; VENUE_FOOTPRINT_METERS
// places the venue graph's 0-100 grid (x=0 west/x=100 east, y=0 north/y=100
// south) over a physically plausible span around whatever stadium is centered.
const FOOTPRINT_METERS = VENUE_FOOTPRINT_METERS;
const METERS_PER_DEGREE_LAT = 111320;

export interface GeoPoint {
  lat: number;
  lng: number;
}

/** Projects the fictional venue graph's normalized grid coordinates onto a
    small real-world footprint centered on the given stadium location, so the
    existing occupancy/routing model can be rendered on a real map. */
export function layoutZonePositions(center: GeoPoint): Record<string, GeoPoint> {
  const metersPerDegreeLng = METERS_PER_DEGREE_LAT * Math.cos((center.lat * Math.PI) / 180);
  const positions: Record<string, GeoPoint> = {};
  for (const node of NODES) {
    const latOffsetM = -((node.y - 50) / 100) * FOOTPRINT_METERS;
    const lngOffsetM = ((node.x - 50) / 100) * FOOTPRINT_METERS;
    positions[node.id] = {
      lat: center.lat + latOffsetM / METERS_PER_DEGREE_LAT,
      lng: center.lng + lngOffsetM / metersPerDegreeLng,
    };
  }
  return positions;
}

export function zoneLabel(zoneId: string): string {
  return NODES.find((n) => n.id === zoneId)?.label ?? zoneId;
}
