import { z } from "zod";
import { badRequest, forbidden, isAllowedOrigin, privateJson, unauthorized } from "@/lib/apiShared";
import { requireVolunteer } from "@/lib/server/auth";
import { database, databaseUnavailable } from "@/lib/server/db";
import { writeAuditWith } from "@/lib/server/audit";

const updateSchema = z.object({
  phone: z.string().trim().min(1).max(30),
  languages: z.array(z.string().trim().min(1).max(40)).max(8),
});

export async function GET(request: Request) {
  try {
    const account = await requireVolunteer(request);
    if (!account) return unauthorized();
    const rows = await database()<{
      id: string; name: string; email: string; phone: string; languages: string[]; status: string; verifiedAt: Date;
    }[]>`
      select v.volunteer_id as id, a.display_name as name, a.email, v.phone, v.languages,
             v.verification_status as status, v.verified_at as "verifiedAt"
        from accounts a join volunteer_profiles v on v.account_id = a.id
       where a.id = ${account.id}
    `;
    return privateJson({ profile: rows[0] });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to read profile" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid profile");
  try {
    const account = await requireVolunteer(request);
    if (!account) return unauthorized();
    const sql = database();
    await sql.begin(async (tx) => {
      await tx`
        update volunteer_profiles set phone = ${parsed.data.phone},
          languages = ${tx.json(parsed.data.languages)}, updated_at = now()
         where account_id = ${account.id}
      `;
      await writeAuditWith(tx, account.id, "volunteer.profile_updated", "account", account.id);
    });
    return Response.json({ updated: true });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to update profile" }, { status: 500 });
  }
}
