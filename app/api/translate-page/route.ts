import { z } from "zod";
import { callClaude } from "@/lib/claude";
import { buildTranslatePageSystem } from "@/lib/prompts";
import { parseStrictJSONArray } from "@/lib/parse";
import { allowRequest, clientIp } from "@/lib/rateLimit";
import { badRequest, rateLimited, aiUnavailable, languageSchema } from "@/lib/apiShared";

/* The whole-page translator batches every UI string still untranslated
   after the offline PAGE_I18N_STATIC pass into one request. Same raised
   budgets as the original (4096 tokens / 20s). */

const bodySchema = z.object({
  language: languageSchema,
  strings: z.array(z.string().max(1000)).min(1).max(400),
});

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid request");
  if (parsed.data.language === "English") return badRequest("Nothing to translate");
  if (!allowRequest("translate-page", clientIp(request), 5000)) return rateLimited();

  const { language, strings } = parsed.data;
  const system = buildTranslatePageSystem(language, strings.length);

  try {
    const raw = await callClaude(system, JSON.stringify(strings), 4096, 20000);
    const translated = parseStrictJSONArray(raw);
    if (!Array.isArray(translated) || translated.length !== strings.length) {
      throw new Error("Translated array length doesn't match source");
    }
    return Response.json({ translations: translated });
  } catch {
    return aiUnavailable();
  }
}
