import { forbidden, isAllowedOrigin, unauthorized } from "@/lib/apiShared";
import { requireVolunteer } from "@/lib/server/auth";
import { database, databaseUnavailable } from "@/lib/server/db";
import { writeAuditWith } from "@/lib/server/audit";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isAllowedOrigin(request)) return forbidden();
  try {
    const account = await requireVolunteer(request);
    if (!account) return unauthorized();
    const { id } = await context.params;
    const completed = await database().begin(async (tx) => {
      const rows = await tx<{ id: string; version: number }[]>`
        update volunteer_tasks set status = 'done', completed_at = now(), version = version + 1
         where id = ${id} and status = 'claimed' and claimed_by = ${account.id}
         returning id, version
      `;
      if (!rows[0]) return null;
      await writeAuditWith(tx, account.id, "task.completed", "volunteer_task", id);
      return rows[0];
    });
    if (!completed) return Response.json({ error: "Task cannot be completed by this account" }, { status: 409 });
    return Response.json(completed);
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to complete task" }, { status: 500 });
  }
}
