import { z } from "zod";
import { callClaude } from "@/lib/claude";
import { ADV_SYSTEM } from "@/lib/prompts";
import { parseStrictJSON } from "@/lib/parse";
import { allowRequest, clientIp } from "@/lib/rateLimit";
import { badRequest, rateLimited, aiUnavailable, LANGUAGES } from "@/lib/apiShared";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — plain-JS module moved verbatim from the original build
import { sanitizeUserText } from "@/lib/logic.js";

const bodySchema = z.object({
  text: z.string().min(1).max(300),
});

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  if (!allowRequest("advisory-broadcast", clientIp(request), 3000)) return rateLimited();

  const text = sanitizeUserText(parsed.data.text, 300);
  if (!text) return badRequest("Empty advisory");

  try {
    const obj = parseStrictJSON(await callClaude(ADV_SYSTEM, text)) as Record<string, unknown>;
    const translations: Record<string, string> = {};
    for (const lang of LANGUAGES) {
      const value = obj[lang];
      if (typeof value !== "string" || !value.trim()) throw new Error("Missing translation for " + lang);
      translations[lang] = sanitizeUserText(value, 200);
    }
    return Response.json({ translations });
  } catch {
    return aiUnavailable();
  }
}
