import { z } from "zod";
import { callAi } from "@/lib/aiProvider";
import { ADV_SYSTEM } from "@/lib/prompts";
import { parseStrictJSON } from "@/lib/parse";
import { enforceRateLimit } from "@/lib/rateLimit";
import { AI_MIN_INTERVAL_MS } from "@/lib/constants";
import { badRequest, aiUnavailable, isAllowedOrigin, forbidden, unauthorized, LANGUAGES } from "@/lib/apiShared";
import { authorizeStaff } from "@/lib/server/auth";
import { sanitizeUserText } from "@/lib/logic.js";

const bodySchema = z.object({
  text: z.string().min(1).max(300),
});

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  if (!(await authorizeStaff(request))) return unauthorized();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  const limit = await enforceRateLimit("advisory-broadcast", request, AI_MIN_INTERVAL_MS["advisory-broadcast"]);
  if (limit) return limit;

  const text = sanitizeUserText(parsed.data.text, 300);
  if (!text) return badRequest("Empty advisory");

  try {
    const obj = parseStrictJSON(await callAi(ADV_SYSTEM, text)) as Record<string, unknown>;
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
