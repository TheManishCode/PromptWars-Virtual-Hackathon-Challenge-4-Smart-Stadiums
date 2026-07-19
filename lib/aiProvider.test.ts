import test from "node:test";
import assert from "node:assert/strict";
import { callAi } from "./aiProvider";

/* Fallback-chain tests with a mocked fetch — no real provider is reachable.
   API keys are read at CALL time inside each provider, so setting them here
   (after import, before any test runs) makes the providers attempt their
   request and hit our mock. Anthropic stays unconfigured: if the chain
   reaches it, it fails fast without touching the network. */
process.env.NVIDIA_API_KEY = "test-key";
process.env.GEMINI_API_KEY = "test-key";
delete process.env.ANTHROPIC_API_KEY;

const realFetch = globalThis.fetch;

function nvidiaReply(text: string) {
  return new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 });
}
function geminiReply(text: string) {
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
}

test("callAi returns the first provider's answer without touching the rest", async (t) => {
  t.after(() => (globalThis.fetch = realFetch));
  const urls: string[] = [];
  globalThis.fetch = (async (url: RequestInfo | URL) => {
    urls.push(String(url));
    return nvidiaReply("hello from nvidia");
  }) as typeof fetch;

  assert.equal(await callAi("system", "user"), "hello from nvidia");
  assert.equal(urls.length, 1);
  assert.match(urls[0], /nvidia/);
});

test("callAi falls back to the next provider on an upstream error", async (t) => {
  t.after(() => (globalThis.fetch = realFetch));
  const urls: string[] = [];
  globalThis.fetch = (async (url: RequestInfo | URL) => {
    urls.push(String(url));
    if (String(url).includes("nvidia")) return new Response("boom", { status: 500 });
    return geminiReply("gemini answer");
  }) as typeof fetch;

  assert.equal(await callAi("system", "user"), "gemini answer");
  assert.equal(urls.length, 2);
  assert.match(urls[0], /nvidia/);
  assert.match(urls[1], /generativelanguage/);
});

test("an empty provider response counts as a failure, not an answer", async (t) => {
  t.after(() => (globalThis.fetch = realFetch));
  globalThis.fetch = (async (url: RequestInfo | URL) => {
    if (String(url).includes("nvidia")) return nvidiaReply(""); // empty → must fall through
    return geminiReply("real answer");
  }) as typeof fetch;

  assert.equal(await callAi("system", "user"), "real answer");
});

test("callAi throws when every provider fails", async (t) => {
  t.after(() => (globalThis.fetch = realFetch));
  globalThis.fetch = (async () => new Response("down", { status: 503 })) as typeof fetch;
  // nvidia 503 → gemini 503 → claude unconfigured (fails fast, no network)
  await assert.rejects(() => callAi("system", "user"));
});
