import { z } from "zod";
import { ZONE_IDS, badRequest, forbidden, isAllowedOrigin } from "@/lib/apiShared";
import { authorizeOccupancyIngest } from "@/lib/server/auth";
import { writeAuditWith } from "@/lib/server/audit";
import { database, databaseUnavailable } from "@/lib/server/db";
import { loadCurrentOccupancy, occupancyUnavailable } from "@/lib/server/occupancy";

const schema = z.object({
  occupancy: z.record(z.enum(ZONE_IDS as [string, ...string[]]), z.number().min(0).max(100))
    .refine((value) => ZONE_IDS.every((zone) => typeof value[zone] === "number"), "Every zone is required"),
  observedAt: z.iso.datetime(),
  source: z.string().trim().min(1).max(80),
});

export async function GET() {
  try {
    return Response.json({ occupancy: await loadCurrentOccupancy() }, {
      headers: { "cache-control": "public, max-age=2, stale-while-revalidate=5" },
    });
  } catch (error) {
    return occupancyUnavailable(error) ?? databaseUnavailable(error)
      ?? Response.json({ error: "Unable to load occupancy" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  if (!authorizeOccupancyIngest(request)) return Response.json({ error: "Authentication required" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid occupancy snapshot");
  const observedAt = new Date(parsed.data.observedAt);
  const ageMs = Date.now() - observedAt.getTime();
  if (ageMs < -60_000 || ageMs > 300_000) return badRequest("Occupancy timestamp is outside the accepted window");

  try {
    const sql = database();
    await sql.begin(async (tx) => {
      for (const zoneId of ZONE_IDS) {
        await tx`
          insert into zone_occupancy_current (zone_id, occupancy_percent, source, observed_at)
          values (${zoneId}, ${parsed.data.occupancy[zoneId]}, ${parsed.data.source}, ${observedAt})
          on conflict (zone_id) do update set
            occupancy_percent = excluded.occupancy_percent, source = excluded.source,
            observed_at = excluded.observed_at, received_at = now()
          where zone_occupancy_current.observed_at <= excluded.observed_at
        `;
      }
      await writeAuditWith(tx, null, "occupancy.ingested", "occupancy_snapshot", observedAt.toISOString(), {
        source: parsed.data.source,
      });
    });
    return new Response(null, { status: 204 });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to store occupancy" }, { status: 500 });
  }
}
