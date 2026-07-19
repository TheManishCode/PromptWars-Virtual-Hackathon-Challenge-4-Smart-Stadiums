import { z } from "zod";
import { badRequest, forbidden, isAllowedOrigin, unauthorized } from "@/lib/apiShared";
import { authorizeStaff, getAuthenticatedAccount } from "@/lib/server/auth";
import { database, databaseUnavailable } from "@/lib/server/db";
import { writeAuditWith } from "@/lib/server/audit";

const schema = z.object({ status: z.enum(["verified", "suspended", "revoked"]) });

export async function PATCH(request: Request, context: { params: Promise<{ accountId: string }> }) {
  if (!isAllowedOrigin(request)) return forbidden();
  if (!(await authorizeStaff(request))) return unauthorized();
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid volunteer status");

  try {
    const { accountId } = await context.params;
    const actor = await getAuthenticatedAccount(request).catch(() => null);
    const accountStatus = parsed.data.status === "verified" ? "active" : parsed.data.status;
    const sql = database();
    const updated = await sql.begin(async (tx) => {
      const rows = await tx<{ accountId: string }[]>`
        update volunteer_profiles set verification_status = ${parsed.data.status}, updated_at = now(),
          verified_at = case when ${parsed.data.status} = 'verified' then coalesce(verified_at, now()) else verified_at end
         where account_id = ${accountId}
         returning account_id as "accountId"
      `;
      if (!rows[0]) return false;
      await tx`update accounts set account_status = ${accountStatus}, updated_at = now() where id = ${accountId}`;
      if (parsed.data.status !== "verified") {
        await tx`delete from auth_sessions where account_id = ${accountId}`;
      }
      await writeAuditWith(tx, actor?.id ?? null, `volunteer.${parsed.data.status}`, "account", accountId);
      return true;
    });
    if (!updated) return Response.json({ error: "Volunteer not found" }, { status: 404 });
    return Response.json({ accountId, status: parsed.data.status });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to update volunteer" }, { status: 500 });
  }
}
