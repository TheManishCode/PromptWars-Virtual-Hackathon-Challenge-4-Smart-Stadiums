import { z } from "zod";
import { callClaude } from "@/lib/claude";
import { EVAC_SYSTEM } from "@/lib/prompts";
import { allowRequest, clientIp } from "@/lib/rateLimit";
import { badRequest, rateLimited, aiUnavailable, occupancyByIdSchema } from "@/lib/apiShared";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { draftEvacuationPlan, ZONES } from "@/lib/logic.js";

/* draftEvacuationPlan() is pure and deterministic — recomputed server-side
   from the validated occupancy so the AI only ever phrases a plan this
   server derived. It never broadcasts anything. */

const bodySchema = z.object({
  occupancy: occupancyByIdSchema,
});

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  if (!allowRequest("evac-draft", clientIp(request), 5000)) return rateLimited();

  const plan = draftEvacuationPlan(parsed.data.occupancy, ZONES);

  try {
    const text = await callClaude(EVAC_SYSTEM, JSON.stringify(plan));
    return Response.json({ text });
  } catch {
    return aiUnavailable();
  }
}
