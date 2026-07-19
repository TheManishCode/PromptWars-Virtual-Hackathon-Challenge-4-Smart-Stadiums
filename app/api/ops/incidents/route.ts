import { z } from "zod";
import { ZONE_IDS, badRequest, forbidden, isAllowedOrigin, privateJson, unauthorized } from "@/lib/apiShared";
import { authorizeStaff, getAuthenticatedAccount } from "@/lib/server/auth";
import { database, databaseUnavailable } from "@/lib/server/db";
import { createIncident } from "@/lib/server/incidents";

const schema = z.object({
  zoneId: z.enum(ZONE_IDS as [string, ...string[]]),
  severity: z.enum(["low", "medium", "high", "critical", "unknown"]),
  category: z.string().trim().min(1).max(40),
  summary: z.string().trim().min(1).max(200),
  recommendedAction: z.string().trim().min(1).max(300),
  rationale: z.string().trim().min(1).max(300),
});

export async function GET(request: Request) {
  if (!(await authorizeStaff(request))) return unauthorized();
  try {
    const incidents = await database()`
      select id, zone_id as "zoneId", severity, category, summary,
             recommended_action as "recommendedAction", rationale, status,
             created_at as "createdAt", updated_at as "updatedAt"
        from incidents order by created_at desc limit 500
    `;
    return privateJson({ incidents });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to load incidents" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  if (!(await authorizeStaff(request))) return unauthorized();
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid incident");
  try {
    const actor = await getAuthenticatedAccount(request);
    if (!actor) return unauthorized();
    return Response.json(await createIncident(actor.id, parsed.data), { status: 201 });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to create incident" }, { status: 500 });
  }
}
