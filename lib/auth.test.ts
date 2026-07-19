import test from "node:test";
import assert from "node:assert/strict";
import { authorizeBootstrap, authorizeStaff } from "./server/auth";

test("bootstrap key cannot authorize normal staff APIs", async () => {
  const previous = process.env.OPS_ACCESS_KEY;
  process.env.OPS_ACCESS_KEY = "bootstrap-secret";
  try {
    const request = new Request("http://localhost", { headers: { "x-ops-key": "bootstrap-secret" } });
    assert.equal(await authorizeBootstrap(request), true);
    assert.equal(await authorizeStaff(request), false);
  } finally {
    if (previous === undefined) delete process.env.OPS_ACCESS_KEY;
    else process.env.OPS_ACCESS_KEY = previous;
  }
});
