import test from "node:test";
import assert from "node:assert/strict";
import { allowRequest, clientIp } from "./rateLimit";

/* The limiter keeps module state — every test uses its own route key/IP so
   they can't interfere. */

test("allowRequest enforces the per-route minimum interval per IP", () => {
  assert.equal(allowRequest("t-route-a", "10.0.0.1", 60_000), true);
  assert.equal(allowRequest("t-route-a", "10.0.0.1", 60_000), false); // too soon
  assert.equal(allowRequest("t-route-a", "10.0.0.2", 60_000), true); // other IP unaffected
  assert.equal(allowRequest("t-route-b", "10.0.0.1", 60_000), true); // other route unaffected
});

test("allowRequest global cap kicks in across routes for one IP", () => {
  const ip = "10.0.0.99";
  let allowed = 0;
  for (let i = 0; i < 30; i++) {
    if (allowRequest("t-global-" + i, ip, 0)) allowed++;
  }
  assert.ok(allowed <= 20, `global cap should stop at 20, allowed ${allowed}`);
  assert.ok(allowed >= 19, "cap fired far too early");
});

function req(headers: Record<string, string>): Request {
  return new Request("http://localhost/", { headers });
}

test("clientIp defaults to the rightmost x-forwarded-for value", () => {
  assert.equal(clientIp(req({ "x-forwarded-for": "6.6.6.6, 203.0.113.7" })), "203.0.113.7");
  assert.equal(clientIp(req({ "x-forwarded-for": "203.0.113.7" })), "203.0.113.7");
});

test("clientIp removes an explicitly configured trusted proxy hop", () => {
  const previous = process.env.TRUSTED_PROXY_HOPS;
  process.env.TRUSTED_PROXY_HOPS = "1";
  try {
    assert.equal(clientIp(req({ "x-forwarded-for": "198.51.100.8, 203.0.113.7" })), "198.51.100.8");
  } finally {
    if (previous === undefined) delete process.env.TRUSTED_PROXY_HOPS;
    else process.env.TRUSTED_PROXY_HOPS = previous;
  }
});

test("clientIp supports an explicit provider header and a stable unknown bucket", () => {
  const previous = process.env.CLIENT_IP_HEADER;
  process.env.CLIENT_IP_HEADER = "x-real-ip";
  try {
    assert.equal(clientIp(req({ "x-real-ip": "198.51.100.4" })), "198.51.100.4");
    assert.equal(clientIp(req({})), "unknown");
  } finally {
    if (previous === undefined) delete process.env.CLIENT_IP_HEADER;
    else process.env.CLIENT_IP_HEADER = previous;
  }
});
