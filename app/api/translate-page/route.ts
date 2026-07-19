import { z } from "zod";
import { callAi } from "@/lib/aiProvider";
import { buildTranslatePageSystem } from "@/lib/prompts";
import { parseStrictJSONArray } from "@/lib/parse";
import { enforceRateLimit } from "@/lib/rateLimit";
import { AI_MIN_INTERVAL_MS } from "@/lib/constants";
import { badRequest, aiUnavailable, isAllowedOrigin, forbidden, languageSchema } from "@/lib/apiShared";

/* The whole-page translator batches every UI string still untranslated
   after the offline PAGE_I18N_STATIC pass into one request. Same raised
   budgets as the original (4096 tokens / 20s). */

const bodySchema = z.object({
  language: languageSchema,
  strings: z.array(z.string().max(1000)).min(1).max(400),
});

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return forbidden();
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  if (parsed.data.language === "English") return badRequest("Nothing to translate");
  const limit = await enforceRateLimit("translate-page", request, AI_MIN_INTERVAL_MS["translate-page"]);
  if (limit) return limit;

  const { language, strings } = parsed.data;
  const system = buildTranslatePageSystem(language, strings.length);

  try {
    const raw = await callAi(system, JSON.stringify(strings), 4096, 20000);
    const translated = parseStrictJSONArray(raw);
    if (!Array.isArray(translated) || translated.length !== strings.length) {
      throw new Error("Translated array length doesn't match source");
    }
    return Response.json({ translations: translated });
  } catch {
    return aiUnavailable();
  }
}
