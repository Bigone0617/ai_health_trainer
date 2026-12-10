import assert from "node:assert/strict";
import test from "node:test";
import { buildWeightChartData } from "../src/lib/weightStats";
import type { WeightLog } from "../src/lib/types";

function log(date: string, weight: number): WeightLog {
  return { id: date, date, weight, createdAt: `${date}T00:00:00Z`, updatedAt: `${date}T00:00:00Z` };
}

test("chart connects September and December measurements without inventing missing days", () => {
  const logs = [log("2026-12-10", 75), log("2026-09-18", 78), log("2026-09-17", 80)];
  const before = structuredClone(logs);
  assert.deepEqual(buildWeightChartData(logs), [
    { date: "2026-09-17", weight: 80, avg7: 80 },
    { date: "2026-09-18", weight: 78, avg7: 79 },
    { date: "2026-12-10", weight: 75, avg7: 75 },
  ]);
  assert.deepEqual(logs, before);
});

test("chart limits measurements while keeping the actual seven-calendar-day average", () => {
  const logs = Array.from({ length: 31 }, (_, i) => log(`2026-10-${String(i + 1).padStart(2, "0")}`, 100 - i));
  const data = buildWeightChartData(logs);
  assert.equal(data.length, 30);
  assert.deepEqual(data[0], { date: "2026-10-02", weight: 99, avg7: 99.5 });
  assert.equal(data.at(-1)?.date, "2026-10-31");
});

test("empty and single measurements remain valid", () => {
  assert.deepEqual(buildWeightChartData([]), []);
  assert.deepEqual(buildWeightChartData([log("2026-09-18", 78)]), [
    { date: "2026-09-18", weight: 78, avg7: 78 },
  ]);
});
