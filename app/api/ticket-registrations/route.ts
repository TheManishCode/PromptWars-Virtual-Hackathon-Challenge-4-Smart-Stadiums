import { z } from "zod";
import { enforceRateLimit } from "@/lib/rateLimit";
import { badRequest, forbidden, isAllowedOrigin, privateJson } from "@/lib/apiShared";
import { newRecordId } from "@/lib/server/auth";
import { database, databaseUnavailable } from "@/lib/server/db";
import { createOpaqueToken, hashToken } from "@/lib/server/security";
import { writeAuditWith } from "@/lib/server/audit";

const schema = z.object({
  name: z.string().trim().min(1).max(60),
  phone: z.string().trim().min(4).max(30),
  seatDetails: z.string().trim().min(1).max(100),
  orderRef: z.string().trim().min(3).max(60),
  consent: z.literal(true),
});

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  const limit = await enforceRateLimit("ticket-registration", request, 5_000);
  if (limit) return limit;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid ticket registration or missing consent");
  try {
    const id = newRecordId();
    const managementToken = createOpaqueToken();
    const retentionDays = Math.min(30, Math.max(1, Number(process.env.TICKET_RETENTION_DAYS ?? 14)));
    const expiresAt = new Date(Date.now() + retentionDays * 86_400_000);
    const sql = database();
    await sql.begin(async (tx) => {
      await tx`
        insert into ticket_registrations
          (id, name, phone, seat_details, order_ref, management_token_hash, consented_at, expires_at)
        values (${id}, ${parsed.data.name}, ${parsed.data.phone}, ${parsed.data.seatDetails},
                ${parsed.data.orderRef}, ${hashToken(managementToken)}, now(), ${expiresAt})
      `;
      await writeAuditWith(tx, null, "ticket_registration.created", "ticket_registration", id, {
        expiresAt: expiresAt.toISOString(),
      });
    });
    return privateJson({ id, managementToken, expiresAt: expiresAt.toISOString() }, { status: 201 });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to save ticket registration" }, { status: 500 });
  }
}
