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
    const claimed = await database().begin(async (tx) => {
      const rows = await tx<{ id: string; version: number }[]>`
        update volunteer_tasks set status = 'claimed', claimed_by = ${account.id},
          claimed_at = now(), version = version + 1
         where id = ${id} and status = 'open'
         returning id, version
      `;
      if (!rows[0]) return null;
      await writeAuditWith(tx, account.id, "task.claimed", "volunteer_task", id);
      return rows[0];
    });
    if (!claimed) return Response.json({ error: "Task is no longer available" }, { status: 409 });
    return Response.json(claimed);
  } catch (error) {
    return databaseUnavailable(error) ?? Response.json({ error: "Unable to claim task" }, { status: 500 });
  }
}
