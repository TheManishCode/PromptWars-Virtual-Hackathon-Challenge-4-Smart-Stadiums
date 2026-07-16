import Anthropic from "@anthropic-ai/sdk";

/* Server-side port of the original callClaude(): fixed model, capped tokens,
   hard timeout. The API key now lives in .env.local (ANTHROPIC_API_KEY) and
   never reaches the browser — the gap the original README flagged.
   The model stays pinned to what the original build shipped with. */

export const CLAUDE_MODEL = "claude-sonnet-4-6";

const client = new Anthropic({
  // Missing key → constructor still works; the call below fails and the
  // route returns 502, which triggers each feature's offline fallback
  // exactly like an unreachable API did in the original.
  apiKey: process.env.ANTHROPIC_API_KEY ?? "",
});

export async function callClaude(
  systemPrompt: string,
  userText: string,
  maxTokens = 1000,
  timeoutMs = 8500
): Promise<string> {
  const response = await client.messages.create(
    {
      model: CLAUDE_MODEL,
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [{ role: "user", content: userText }],
    },
    { timeout: timeoutMs }
  );
  const text = response.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
  if (!text) throw new Error("Empty model response");
  return text;
}
