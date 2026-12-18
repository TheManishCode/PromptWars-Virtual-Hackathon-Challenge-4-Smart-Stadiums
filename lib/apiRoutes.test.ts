import test from "node:test";
import assert from "node:assert/strict";
import { POST as fanChat } from "../app/api/fan-chat/route";
import { POST as triage } from "../app/api/incident-triage/route";
import { isAllowedOrigin } from "./apiShared";

/* Validation-layer tests: no AI provider keys are set in the test env, so
   these only exercise the request gate (origin → schema → rate limit),
   which must reject bad input long before any model or upstream is hit. */

const OCCUPANCY = {
  "gate-a": 42, "gate-b": 35, "gate-c": 71, "gate-d": 28,
  "concourse-n": 55, "concourse-s": 48, "section-100s": 63, "section-130s": 38,
};

function post(url: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

test("fan-chat rejects malformed bodies with 400", async () => {
  assert.equal((await fanChat(post("http://x/api/fan-chat", { message: "hi" }))).status, 400);
  assert.equal((await fanChat(post("http://x/api/fan-chat", null))).status, 400);
  const res = await fanChat(
    post("http://x/api/fan-chat", {
      message: "hi",
      zone: "not-a-zone", // fails the zone allowlist
      language: "English",
      simpleLanguage: false,
      occupancy: OCCUPANCY,
    })
  );
  assert.equal(res.status, 400);
});

test("fan-chat rejects unknown language and oversized history", async () => {
  const base = { message: "hi", zone: "gate-a", simpleLanguage: false, occupancy: OCCUPANCY };
  assert.equal((await fanChat(post("http://x/", { ...base, language: "Klingon" }))).status, 400);
  const history = Array.from({ length: 9 }, () => ({ role: "user", text: "x" }));
  assert.equal((await fanChat(post("http://x/", { ...base, language: "English", history }))).status, 400);
});

test("incident-triage does not accept the bootstrap key as staff authentication", async () => {
  const previous = process.env.OPS_ACCESS_KEY;
  process.env.OPS_ACCESS_KEY = "test-ops-key";
  const headers = { "x-ops-key": "test-ops-key" };
  assert.equal((await triage(post("http://x/", { zone: "gate-a", text: "spill", zoneOccupancy: 400 }, headers))).status, 401);
  assert.equal((await triage(post("http://x/", { zone: "gate-a", text: "" }, headers))).status, 401);
  if (previous === undefined) delete process.env.OPS_ACCESS_KEY;
  else process.env.OPS_ACCESS_KEY = previous;
});

/* isAllowedOrigin falls back to the request URL's own origin only when
   PUBLIC_APP_ORIGIN isn't configured — these tests assume that fallback, so
   they must isolate themselves from whatever the ambient environment (CI,
   a developer's .env.local) has actually set it to. */
function withoutPublicAppOrigin<T>(fn: () => T): T {
  const previous = process.env.PUBLIC_APP_ORIGIN;
  delete process.env.PUBLIC_APP_ORIGIN;
  try {
    return fn();
  } finally {
    if (previous !== undefined) process.env.PUBLIC_APP_ORIGIN = previous;
  }
}

test("cross-origin browser POSTs are refused, same-origin and tools pass", async () => {
  const cross = post("http://ours.example/api/fan-chat", {}, { origin: "https://evil.example", host: "ours.example" });
  assert.equal(withoutPublicAppOrigin(() => isAllowedOrigin(cross)), false);
  assert.equal((await fanChat(cross)).status, 403);

  const same = post("http://ours.example/", {}, { origin: "http://ours.example", host: "ours.example" });
  assert.equal(withoutPublicAppOrigin(() => isAllowedOrigin(same)), true);
  const noOrigin = post("http://ours.example/", {}, { host: "ours.example" });
  assert.equal(withoutPublicAppOrigin(() => isAllowedOrigin(noOrigin)), true);
});

test("origin matching includes the scheme, not only the host", () => {
  const downgrade = post("https://ours.example/", {}, { origin: "http://ours.example" });
  assert.equal(withoutPublicAppOrigin(() => isAllowedOrigin(downgrade)), false);
});
