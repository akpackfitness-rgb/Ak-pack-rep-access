import test from "node:test";
import assert from "node:assert/strict";
import { parseLimit } from "./attendanceLimit.js";

test("parseLimit falls back for invalid limit values", () => {
  const invalidValues: unknown[] = [
    undefined,
    null,
    "",
    "   ",
    "abc",
    "10abc",
    "1e2",
    "-5",
    "0",
    [],
    {},
  ];

  for (const value of invalidValues) {
    assert.equal(parseLimit(value), 100);
  }
});

test("parseLimit parses valid positive integers", () => {
  assert.equal(parseLimit("1"), 1);
  assert.equal(parseLimit("25"), 25);
  assert.equal(parseLimit(" 42 "), 42);
});

test("parseLimit clamps large values to max limit", () => {
  assert.equal(parseLimit("500"), 500);
  assert.equal(parseLimit("501"), 500);
  assert.equal(parseLimit("9999"), 500);
});

test("parseLimit supports custom fallback", () => {
  assert.equal(parseLimit("bad", 50), 50);
});
