import { z } from "zod";
import { callClaude } from "@/lib/claude";
import { buildSopSystemPrompt } from "@/lib/prompts";
import { allowRequest, clientIp } from "@/lib/rateLimit";
import { badRequest, rateLimited, aiUnavailable } from "@/lib/apiShared";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { sanitizeUserText } from "@/lib/logic.js";

const bodySchema = z.object({
  question: z.string().min(1).max(300),
  simpleLanguage: z.boolean(),
});

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  if (!allowRequest("sop-chat", clientIp(request), 2500)) return rateLimited();

  const question = sanitizeUserText(parsed.data.question, 300);
  if (!question) return badRequest("Empty question");

  try {
    const reply = await callClaude(buildSopSystemPrompt(parsed.data.simpleLanguage), question);
    return Response.json({ reply });
  } catch {
    return aiUnavailable();
  }
}
