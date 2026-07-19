import { z } from "zod";
import { LANGUAGES, ZONE_IDS, badRequest, forbidden, isAllowedOrigin, unauthorized } from "@/lib/apiShared";
import { authorizeOpsLead, getAuthenticatedAccount, newRecordId } from "@/lib/server/auth";
import { database, databaseUnavailable } from "@/lib/server/db";
import { writeAuditWith } from "@/lib/server/audit";

const translationShape: Record<string, z.ZodString> = {};
for (const language of LANGUAGES) translationShape[language] = z.string().trim().min(1).max(300);

const schema = z.object({
  zoneId: z.union([z.literal("all"), z.enum(ZONE_IDS as [string, ...string[]])]),
  severity: z.enum(["notice", "elevated", "critical"]),
  translations: z.object(translationShape),
});

export async function GET() {
  try {
    const advisories = await database()`
      select id, zone_id as "zoneId", severity, translations, created_at as "createdAt"
        from advisories where active = true order by created_at desc limit 50
    `;
    return Response.json({ advisories });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to load advisories" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  if (!(await authorizeOpsLead(request))) return unauthorized();
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid advisory");
  try {
    const actor = await getAuthenticatedAccount(request).catch(() => null);
    const id = newRecordId();
    const sql = database();
    await sql.begin(async (tx) => {
      await tx`
        insert into advisories (id, zone_id, severity, translations, created_by)
        values (${id}, ${parsed.data.zoneId}, ${parsed.data.severity}, ${tx.json(parsed.data.translations)}, ${actor?.id ?? null})
      `;
      await writeAuditWith(tx, actor?.id ?? null, "advisory.published", "advisory", id, {
        zoneId: parsed.data.zoneId,
        severity: parsed.data.severity,
      });
    });
    return Response.json({ id, createdAt: new Date().toISOString() }, { status: 201 });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to publish advisory" }, { status: 500 });
  }
}
