import test from "node:test";
import assert from "node:assert/strict";
import {
  DEVELOPMENT_SESSION_COOKIE,
  clearSessionCookie,
  constantTimeEqual,
  createOpaqueToken,
  hashToken,
  readCookie,
  sessionCookie,
} from "./server/security";

test("opaque credentials are random and only their hashes need persistence", () => {
  const first = createOpaqueToken();
  const second = createOpaqueToken();
  assert.notEqual(first, second);
  assert.ok(first.length >= 40);
  assert.match(hashToken(first), /^[a-f0-9]{64}$/);
  assert.notEqual(hashToken(first), first);
});

test("constant-time comparison accepts only identical values", () => {
  assert.equal(constantTimeEqual("same", "same"), true);
  assert.equal(constantTimeEqual("same", "different"), false);
  assert.equal(constantTimeEqual("short", "longer"), false);
});

test("session cookies are HttpOnly, strict, scoped, and readable from requests", () => {
  const header = sessionCookie("secret token");
  assert.match(header, /HttpOnly/);
  assert.match(header, /SameSite=Strict/);
  assert.match(header, /Path=\//);
  assert.doesNotMatch(header, /Max-Age/);
  const request = new Request("http://localhost", { headers: { cookie: `${DEVELOPMENT_SESSION_COOKIE}=secret%20token; other=x` } });
  assert.equal(readCookie(request, DEVELOPMENT_SESSION_COOKIE), "secret token");
  const malformed = new Request("http://localhost", { headers: { cookie: `${DEVELOPMENT_SESSION_COOKIE}=%E0%A4%A` } });
  assert.equal(readCookie(malformed, DEVELOPMENT_SESSION_COOKIE), null);
  assert.match(clearSessionCookie(), /Max-Age=0/);
});
