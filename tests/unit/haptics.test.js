// Vibration pulses must be long enough to feel on a phone.
import test from "node:test";
import assert from "node:assert/strict";

test("no vibration pulse is shorter than 40 ms", async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  const { PATTERNS } = await import("../../src/ui/haptics.js");
  for (const [name, pattern] of Object.entries(PATTERNS)) {
    const pulses = [pattern].flat().filter((_, i) => i % 2 === 0);
    assert.ok(pulses.every((ms) => ms >= 40), name);
  }
});
