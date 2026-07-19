import { z } from "zod";
import { badRequest, forbidden, isAllowedOrigin } from "@/lib/apiShared";
import { database, databaseUnavailable } from "@/lib/server/db";
import { hashToken } from "@/lib/server/security";
import { enforceRateLimit } from "@/lib/rateLimit";
import { writeAuditWith } from "@/lib/server/audit";

const schema = z.object({ managementToken: z.string().min(32).max(256) });

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isAllowedOrigin(request)) return forbidden();
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Management token is required");
  const limit = await enforceRateLimit("ticket-registration-delete", request, 2_000);
  if (limit) return limit;
  try {
    const { id } = await context.params;
    const deleted = await database().begin(async (tx) => {
      const rows = await tx<{ id: string }[]>`
        delete from ticket_registrations
         where id = ${id} and management_token_hash = ${hashToken(parsed.data.managementToken)}
         returning id
      `;
      if (!rows[0]) return false;
      await writeAuditWith(tx, null, "ticket_registration.deleted_by_fan", "ticket_registration", id);
      return true;
    });
    if (!deleted) return Response.json({ error: "Registration not found" }, { status: 404 });
    return new Response(null, { status: 204 });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to delete registration" }, { status: 500 });
  }
}
