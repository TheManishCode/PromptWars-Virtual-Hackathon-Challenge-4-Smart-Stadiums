import { z } from "zod";
import { ZONE_IDS, badRequest, forbidden, isAllowedOrigin, privateJson, unauthorized } from "@/lib/apiShared";
import { authorizeStaff, getAuthenticatedAccount, newRecordId } from "@/lib/server/auth";
import { database, databaseUnavailable } from "@/lib/server/db";
import { writeAuditWith } from "@/lib/server/audit";

const schema = z.object({
  zoneId: z.enum(ZONE_IDS as [string, ...string[]]),
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).default(""),
  languagesNeeded: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
});

export async function GET(request: Request) {
  try {
    if (!(await getAuthenticatedAccount(request))) return unauthorized();
    const tasks = await database()`
      select t.id, t.zone_id as "zoneId", t.title, t.description,
             t.languages_needed as "languagesNeeded", t.status, t.created_at as "createdAt",
             a.display_name as "assigneeName", v.volunteer_id as "assigneeVolunteerId",
             v.languages as "assigneeLanguages", t.version
        from volunteer_tasks t
        left join accounts a on a.id = t.claimed_by
        left join volunteer_profiles v on v.account_id = t.claimed_by
       order by t.created_at desc limit 200
    `;
    return privateJson({ tasks });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to load tasks" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid task");
  try {
    if (!(await authorizeStaff(request))) return unauthorized();
    const account = await getAuthenticatedAccount(request);
    if (!account) return unauthorized();
    const id = newRecordId();
    const sql = database();
    await sql.begin(async (tx) => {
      await tx`
        insert into volunteer_tasks (id, zone_id, title, description, languages_needed, created_by)
        values (${id}, ${parsed.data.zoneId}, ${parsed.data.title}, ${parsed.data.description},
                ${tx.json(parsed.data.languagesNeeded)}, ${account.id})
      `;
      await writeAuditWith(tx, account.id, "task.created", "volunteer_task", id);
    });
    return Response.json({ id, status: "open", version: 1 }, { status: 201 });
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to create task" }, { status: 500 });
  }
}
