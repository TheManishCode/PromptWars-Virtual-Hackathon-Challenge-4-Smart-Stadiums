import { z } from "zod";
import { callAi } from "@/lib/aiProvider";
import { buildSopSystemPrompt } from "@/lib/prompts";
import { enforceRateLimit } from "@/lib/rateLimit";
import { AI_MIN_INTERVAL_MS } from "@/lib/constants";
import { badRequest, isAllowedOrigin, forbidden, unauthorized } from "@/lib/apiShared";
import { authorizeOperationsUser } from "@/lib/server/auth";
import { sanitizeUserText, SOP_KB } from "@/lib/logic.js";

const bodySchema = z.object({
  question: z.string().min(1).max(300),
  simpleLanguage: z.boolean(),
});

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  if (!(await authorizeOperationsUser(request))) return unauthorized();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  const limit = await enforceRateLimit("sop-chat", request, AI_MIN_INTERVAL_MS["sop-chat"]);
  if (limit) return limit;

  const question = sanitizeUserText(parsed.data.question, 300);
  if (!question) return badRequest("Empty question");

  try {
    const reply = await callAi(buildSopSystemPrompt(parsed.data.simpleLanguage), question);
    return Response.json({ reply, generatedBy: "ai" });
  } catch {
    const normalized = question.toLowerCase();
    const entry = Object.entries(SOP_KB).find(([key]) => normalized.includes(key.replaceAll("_", " ")));
    const reply = entry?.[1] ?? "Contact dispatch, state your exact zone and the situation, and follow supervisor instructions. Do not improvise a safety procedure.";
    return Response.json({ reply, generatedBy: "approved-sop-fallback" });
  }
}
