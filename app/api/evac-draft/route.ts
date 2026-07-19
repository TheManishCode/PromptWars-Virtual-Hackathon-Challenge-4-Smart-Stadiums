import { z } from "zod";
import { callAi } from "@/lib/aiProvider";
import { EVAC_SYSTEM } from "@/lib/prompts";
import { enforceRateLimit } from "@/lib/rateLimit";
import { AI_MIN_INTERVAL_MS } from "@/lib/constants";
import { badRequest, isAllowedOrigin, forbidden, unauthorized, occupancyByIdSchema } from "@/lib/apiShared";
import { authorizeStaff } from "@/lib/server/auth";
import { draftEvacuationPlan, ZONES } from "@/lib/logic.js";
import { loadCurrentOccupancy, occupancyUnavailable } from "@/lib/server/occupancy";
import { databaseUnavailable } from "@/lib/server/db";

/* draftEvacuationPlan() is pure and deterministic — recomputed server-side
   from the validated occupancy so the AI only ever phrases a plan this
   server derived. It never broadcasts anything. */

const bodySchema = z.object({
  occupancy: occupancyByIdSchema,
});

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  if (!(await authorizeStaff(request))) return unauthorized();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  const limit = await enforceRateLimit("evac-draft", request, AI_MIN_INTERVAL_MS["evac-draft"]);
  if (limit) return limit;

  let occupancy: Record<string, number>;
  try {
    occupancy = await loadCurrentOccupancy();
  } catch (error) {
    return occupancyUnavailable(error) ?? databaseUnavailable(error)
      ?? Response.json({ error: "Unable to load occupancy" }, { status: 500 });
  }
  const plan = draftEvacuationPlan(occupancy, ZONES);

  try {
    const text = await callAi(EVAC_SYSTEM, JSON.stringify(plan));
    return Response.json({ text, plan, generatedBy: "ai", approvalStatus: "draft" });
  } catch {
    return Response.json({
      text: plan.lines.join("\n"), plan, generatedBy: "deterministic-fallback", approvalStatus: "draft",
    });
  }
}
