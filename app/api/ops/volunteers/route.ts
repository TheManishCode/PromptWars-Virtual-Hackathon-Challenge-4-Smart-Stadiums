import { authorizeStaff } from "@/lib/server/auth";
import { database, databaseUnavailable } from "@/lib/server/db";
import { privateJson, unauthorized } from "@/lib/apiShared";

export async function GET(request: Request) {
  if (!(await authorizeStaff(request))) return unauthorized();
  try {
    const volunteers = await database()`
      select a.id as "accountId", v.volunteer_id as id, a.display_name as name,
             a.email, v.phone, v.languages, v.verification_status as status,
             v.verification_method as "verificationMethod", v.verified_at as "verifiedAt"
        from accounts a join volunteer_profiles v on v.account_id = a.id
       order by a.display_name
    `;
    return privateJson({ volunteers });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to load volunteers" }, { status: 500 });
  }
}
