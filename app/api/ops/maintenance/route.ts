import { forbidden, isAllowedOrigin, unauthorized } from "@/lib/apiShared";
import { authorizeMaintenance } from "@/lib/server/auth";
import { database, databaseUnavailable } from "@/lib/server/db";

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  if (!(await authorizeMaintenance(request))) return unauthorized();
  try {
    const sql = database();
    const result = await sql.begin(async (tx) => {
      const sessions = await tx`delete from auth_sessions where expires_at <= now() returning token_hash`;
      const invitations = await tx`delete from account_invitations where expires_at <= now() returning token_hash`;
      const tickets = await tx`delete from ticket_registrations where expires_at <= now() returning id`;
      const rateLimits = await tx`delete from api_rate_limits where last_request_at <= now() - interval '1 day' returning subject_key`;
      return { sessions: sessions.count, invitations: invitations.count, tickets: tickets.count, rateLimits: rateLimits.count };
    });
    return Response.json({ deleted: result });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Maintenance failed" }, { status: 500 });
  }
}
