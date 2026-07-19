import { forbidden, isAllowedOrigin, unauthorized } from "@/lib/apiShared";
import { authorizeOpsLead, getAuthenticatedAccount } from "@/lib/server/auth";
import { database, databaseUnavailable } from "@/lib/server/db";
import { writeAuditWith } from "@/lib/server/audit";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isAllowedOrigin(request)) return forbidden();
  if (!(await authorizeOpsLead(request))) return unauthorized();
  try {
    const { id } = await context.params;
    const actor = await getAuthenticatedAccount(request).catch(() => null);
    const updated = await database().begin(async (tx) => {
      const rows = await tx<{ id: string }[]>`
        update advisories set active = false, cleared_at = now()
         where id = ${id} and active = true returning id
      `;
      if (!rows[0]) return false;
      await writeAuditWith(tx, actor?.id ?? null, "advisory.cleared", "advisory", id);
      return true;
    });
    if (!updated) return Response.json({ error: "Advisory not found" }, { status: 404 });
    return new Response(null, { status: 204 });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to clear advisory" }, { status: 500 });
  }
}
