import assert from "node:assert/strict";
import test from "node:test";
import { databaseConflict, databaseUnavailable, DatabaseNotConfiguredError } from "./server/db";

test("database failures map to safe availability and conflict responses", async () => {
  assert.equal(databaseUnavailable(new DatabaseNotConfiguredError())?.status, 503);
  assert.equal(databaseUnavailable({ code: "08006" })?.status, 503);
  assert.equal(databaseUnavailable({ code: "ECONNREFUSED" })?.status, 503);
  assert.equal(databaseUnavailable({ code: "23505" }), null);
  const conflict = databaseConflict({ code: "23505" }, "Already assigned");
  assert.equal(conflict?.status, 409);
  assert.deepEqual(await conflict?.json(), { error: "Already assigned" });
});
