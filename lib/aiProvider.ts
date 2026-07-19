import Anthropic from "@anthropic-ai/sdk";

/* Multi-provider AI call with fallback: NVIDIA (main) -> Gemini -> Claude.
   Every feature route calls the single callAi() entry point below and never
   knows which provider actually answered — if the main provider is down,
   rate-limited, or misconfigured, the next one in the chain picks it up
   silently. Only if every provider fails does the caller see an error (and
   each route's own offline fallback takes over from there, same as before). */

/* Every tunable has an env override (see .env.local.example) so models,
   sampling and provider order can change per deployment without a code
   edit — the literals here are only the defaults. */
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "claude-haiku-4-5-20251001";
const NVIDIA_MODEL = process.env.NVIDIA_MODEL || "meta/llama-3.1-8b-instruct";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash-lite";
const AI_TEMPERATURE = Number(process.env.AI_TEMPERATURE ?? 0.3);

type Provider = (systemPrompt: string, userText: string, maxTokens: number, timeoutMs: number) => Promise<string>;

async function callNvidia(systemPrompt: string, userText: string, maxTokens: number, timeoutMs: number): Promise<string> {
  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) throw new Error("NVIDIA_API_KEY not configured");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: NVIDIA_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userText },
        ],
        max_tokens: maxTokens,
        temperature: AI_TEMPERATURE,
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`NVIDIA API returned ${res.status}`);
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error("Empty NVIDIA response");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(systemPrompt: string, userText: string, maxTokens: number, timeoutMs: number): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY not configured");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userText }] }],
        generationConfig: { temperature: AI_TEMPERATURE, maxOutputTokens: maxTokens },
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Gemini API returned ${res.status}`);
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) throw new Error("Empty Gemini response");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

const anthropicClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY ?? "" });

async function callClaudeProvider(systemPrompt: string, userText: string, maxTokens: number, timeoutMs: number): Promise<string> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY not configured");
  const response = await anthropicClient.messages.create(
    { model: CLAUDE_MODEL, max_tokens: maxTokens, system: systemPrompt, messages: [{ role: "user", content: userText }] },
    { timeout: timeoutMs }
  );
  const text = response.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
  if (!text) throw new Error("Empty Claude response");
  return text;
}

const ALL_PROVIDERS: Record<string, Provider> = {
  nvidia: callNvidia,
  gemini: callGemini,
  claude: callClaudeProvider,
};

// Priority order, overridable per deployment: AI_PROVIDER_ORDER="gemini,claude"
const PROVIDERS: { name: string; call: Provider }[] = (process.env.AI_PROVIDER_ORDER || "nvidia,gemini,claude")
  .split(",")
  .map((s) => s.trim())
  .filter((name) => name in ALL_PROVIDERS)
  .map((name) => ({ name, call: ALL_PROVIDERS[name] }));

const DEFAULT_MAX_TOKENS = Number(process.env.AI_MAX_TOKENS ?? 1000);
const DEFAULT_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS ?? 8500);
// Hard ceiling for one callAi() across ALL fallback attempts — keeps the
// worst case (every provider timing out in sequence) inside typical
// serverless/request limits instead of stacking three full timeouts.
const OVERALL_BUDGET_MS = Number(process.env.AI_OVERALL_BUDGET_MS ?? 20_000);

export async function callAi(
  systemPrompt: string,
  userText: string,
  maxTokens = DEFAULT_MAX_TOKENS,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<string> {
  const deadline = Date.now() + Math.max(timeoutMs, OVERALL_BUDGET_MS);
  let lastError: unknown;
  for (const provider of PROVIDERS) {
    const remaining = deadline - Date.now();
    if (remaining <= 250) break; // not enough time left for a real attempt
    try {
      return await provider.call(systemPrompt, userText, maxTokens, Math.min(timeoutMs, remaining));
    } catch (err) {
      lastError = err;
      console.error(`AI provider "${provider.name}" failed, trying next:`, err);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("All AI providers failed");
}
