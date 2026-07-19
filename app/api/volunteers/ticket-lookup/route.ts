import { z } from "zod";
import { badRequest, forbidden, isAllowedOrigin, privateJson, unauthorized } from "@/lib/apiShared";
import { requireVolunteer } from "@/lib/server/auth";
import { database, databaseUnavailable } from "@/lib/server/db";
import { writeAudit } from "@/lib/server/audit";
import { enforceRateLimit } from "@/lib/rateLimit";

const schema = z.object({
  orderRef: z.string().trim().min(3).max(60),
  phoneLast4: z.string().regex(/^\d{4}$/),
});

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Exact order reference and last four phone digits are required");
  const limit = await enforceRateLimit("ticket-lookup", request, 2_000);
  if (limit) return limit;
  try {
    const account = await requireVolunteer(request);
    if (!account) return unauthorized();
    const rows = await database()<{
      id: string; name: string; phone: string; seatDetails: string; orderRef: string;
    }[]>`
      select id, name, phone, seat_details as "seatDetails", order_ref as "orderRef"
        from ticket_registrations
       where lower(order_ref) = lower(${parsed.data.orderRef})
         and right(regexp_replace(phone, '[^0-9]', '', 'g'), 4) = ${parsed.data.phoneLast4}
         and expires_at > now()
       limit 5
    `;
    await writeAudit(account.id, "ticket.lookup", "ticket_registration", rows[0]?.id ?? "not-found", {
      resultCount: rows.length,
    });
    return privateJson({ registrations: rows });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to search registrations" }, { status: 500 });
  }
}
