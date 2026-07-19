import test from "node:test";
import assert from "node:assert/strict";
import { parseStrictJSON, parseStrictJSONArray } from "./parse";

test("parseStrictJSON extracts an object from clean and fenced responses", () => {
  assert.deepEqual(parseStrictJSON('{"a":1}'), { a: 1 });
  assert.deepEqual(parseStrictJSON('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseStrictJSON('Sure! Here you go: {"a":{"b":2}} hope that helps'), { a: { b: 2 } });
});

test("parseStrictJSON throws when there is no object", () => {
  assert.throws(() => parseStrictJSON("no json here"));
  assert.throws(() => parseStrictJSON("} backwards {"));
});

test("parseStrictJSONArray extracts an array, tolerating fences and prose", () => {
  assert.deepEqual(parseStrictJSONArray('["a","b"]'), ["a", "b"]);
  assert.deepEqual(parseStrictJSONArray('```\n["x"]\n```'), ["x"]);
  assert.throws(() => parseStrictJSONArray('{"not":"array"}'));
});
