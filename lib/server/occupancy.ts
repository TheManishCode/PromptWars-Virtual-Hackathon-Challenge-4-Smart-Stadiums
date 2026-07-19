import { ZONE_IDS } from "@/lib/apiShared";
import { database } from "./db";

export class OccupancyUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OccupancyUnavailableError";
  }
}

export async function loadCurrentOccupancy(): Promise<Record<string, number>> {
  const maxAgeSeconds = Math.min(600, Math.max(10, Number(process.env.OCCUPANCY_MAX_AGE_SECONDS ?? 120)));
  const rows = await database()<{
    zoneId: string; occupancy: number; observedAt: Date;
  }[]>`
    select zone_id as "zoneId", occupancy_percent::float8 as occupancy,
           observed_at as "observedAt"
      from zone_occupancy_current
     where observed_at >= now() - (${maxAgeSeconds} * interval '1 second')
  `;
  const occupancy = Object.fromEntries(rows.map((row) => [row.zoneId, row.occupancy]));
  if (!ZONE_IDS.every((zoneId) => Number.isFinite(occupancy[zoneId]))) {
    throw new OccupancyUnavailableError("A complete fresh occupancy snapshot is unavailable");
  }
  return occupancy;
}

export function occupancyUnavailable(error: unknown): Response | null {
  return error instanceof OccupancyUnavailableError
    ? Response.json({ error: error.message }, { status: 503, headers: { "cache-control": "no-store" } })
    : null;
}
