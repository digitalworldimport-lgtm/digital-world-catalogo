import test from "node:test";
import assert from "node:assert/strict";
import { MAX_COMPARE, normalizeCompareIds, toggleCompareId } from "../compare-core.js";

test("comparison state accepts unique safe product IDs and caps selection at three", () => {
  assert.equal(MAX_COMPARE, 3);
  assert.deepEqual(normalizeCompareIds(["DW-SON-001", "DW-SON-001", "../secret", 3, "DW-SON-002", "DW-SON-003", "DW-SON-004"]), [
    "DW-SON-001", "DW-SON-002", "DW-SON-003"
  ]);
});

test("comparison selection adds, removes, and refuses a fourth product without losing existing choices", () => {
  let state = [];
  for (const id of ["DW-SON-001", "DW-SON-002", "DW-SON-003"]) {
    const result = toggleCompareId(state, id);
    assert.equal(result.reason, "added");
    state = result.ids;
  }
  const fourth = toggleCompareId(state, "DW-SON-004");
  assert.equal(fourth.reason, "limit");
  assert.equal(fourth.changed, false);
  assert.deepEqual(fourth.ids, state);
  assert.deepEqual(toggleCompareId(state, "DW-SON-002").ids, ["DW-SON-001", "DW-SON-003"]);
});

test("invalid comparison state and markup-like IDs are rejected", () => {
  assert.deepEqual(normalizeCompareIds("{bad"), []);
  assert.deepEqual(normalizeCompareIds({ id: "DW-SON-001" }), []);
  assert.equal(toggleCompareId([], "<img src=x>").reason, "invalid");
});

test("comparison renderer uses DOM text nodes and does not send network requests", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../comparison.js", import.meta.url), "utf8");
  assert.match(source, /textContent\s*=/);
  assert.doesNotMatch(source, /innerHTML|fetch\s*\(/);
  assert.match(source, /dw-compare-v1/);
  assert.match(source, /aria-pressed/);
});