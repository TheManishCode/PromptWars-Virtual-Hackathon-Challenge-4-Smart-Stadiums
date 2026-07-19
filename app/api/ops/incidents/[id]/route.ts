import { z } from "zod";
import { badRequest, forbidden, isAllowedOrigin, unauthorized } from "@/lib/apiShared";
import { authorizeStaff, getAuthenticatedAccount } from "@/lib/server/auth";
import { database, databaseUnavailable } from "@/lib/server/db";
import { writeAuditWith } from "@/lib/server/audit";

const schema = z.object({ status: z.enum(["acknowledged", "resolved"]) });

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isAllowedOrigin(request)) return forbidden();
  if (!(await authorizeStaff(request))) return unauthorized();
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid incident status");
  try {
    const { id } = await context.params;
    const actor = await getAuthenticatedAccount(request).catch(() => null);
    const updated = await database().begin(async (tx) => {
      const rows = await tx<{ id: string }[]>`
        update incidents set status = ${parsed.data.status}, updated_at = now()
         where id = ${id} and status <> 'resolved' returning id
      `;
      if (!rows[0]) return false;
      await writeAuditWith(tx, actor?.id ?? null, `incident.${parsed.data.status}`, "incident", id);
      return true;
    });
    if (!updated) return Response.json({ error: "Incident not found or already resolved" }, { status: 409 });
    return Response.json({ id, status: parsed.data.status });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to update incident" }, { status: 500 });
  }
}
