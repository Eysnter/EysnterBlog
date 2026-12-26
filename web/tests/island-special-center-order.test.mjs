import test from "node:test";
import assert from "node:assert/strict";
import { orderIslandCenterModules } from "../src/components/island-journal/island-center-modules.ts";

test("legacy layout uses the existing native section order", () => {
  assert.deepEqual(orderIslandCenterModules(undefined, ["hero","filter","list"]), ["hero","filter","list"]);
});
test("explicit layout preserves reorder without inventing missing sections", () => {
  assert.deepEqual(orderIslandCenterModules([{id:"list"},{id:"hero"}], ["hero","filter","list"]), ["list","hero"]);
});
test("ignores unsupported and duplicate ids, and honors explicit empty layout", () => {
  assert.deepEqual(orderIslandCenterModules([{id:"list"},{id:"unknown"},{id:"list"}], ["hero","list"]), ["list"]);
  assert.deepEqual(orderIslandCenterModules([], ["hero","list"]), []);
});
