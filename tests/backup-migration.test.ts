import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseNextSetBackup } from "../src/lib/nextsetBackup";
import {
  guestMigrationId,
  migrateLocalIntoSupabase,
} from "../src/lib/storage/migrateLocalToSupabase";

const ids = {
  user: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  routine: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  session: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  weight: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  exercise: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
};
const iso = "2026-12-08T00:00:00.000Z";
const date = "2026-12-08";
const fixture = {
  version: 1,
  exportedAt: iso,
  routines: [{
    id: ids.routine, name: "운동", createdAt: iso, updatedAt: iso,
    exercises: [{
      id: ids.exercise, name: "테스트", sets: 3, targetReps: 8, targetWeight: 12,
      incrementWeight: 2, order: 0,
    }],
  }],
  weeklySchedule: { monday: ids.routine, tuesday: ids.routine },
  workoutSessions: [{
    id: ids.session, routineId: ids.routine, routineName: "운동", date, completedAt: iso,
    exercises: [{
      routineExerciseId: ids.exercise, name: "테스트", targetSets: 3, targetReps: 8,
      targetWeight: 12, incrementWeight: 2, successful: false, nextTargetWeight: 12,
      sets: [{ setNumber: 2, targetWeight: 12, targetReps: 8, actualWeight: 12, actualReps: 8 }],
    }],
  }],
  weightLogs: [{ id: ids.weight, date, weight: 70, createdAt: iso, updatedAt: iso }],
};

test("backup accepts partial workout sets and preserves sessions of deleted routines", () => {
  assert.deepEqual(parseNextSetBackup(JSON.stringify(fixture)), fixture);
  const removed = { ...fixture, routines: [], weeklySchedule: {} };
  assert.equal(parseNextSetBackup(JSON.stringify(removed)).workoutSessions[0].routineId, "");
});

test("backup rejects incomplete files, missing routine references, and invalid nested sets", () => {
  assert.throws(() => parseNextSetBackup(JSON.stringify({ version: 1, exportedAt: iso })));
  assert.throws(() => parseNextSetBackup(JSON.stringify({ ...fixture, routines: [] })));
  const bad = structuredClone(fixture);
  bad.workoutSessions[0].exercises[0].sets[0].setNumber = 4;
  assert.throws(() => parseNextSetBackup(JSON.stringify(bad)));
});

test("guest migration can retry after partial failure without duplicates or overwrites", async () => {
  type Row = Record<string, unknown>;
  const tables: Record<string, Row[]> = {
    routines: [],
    workout_sessions: [],
    weight_logs: [{ user_id: ids.user, date, weight: 65 }],
    weekly_schedules: [{ user_id: ids.user, monday: "cloud", tuesday: null }],
  };
  let failSessions = true;
  const client = {
    from(table: string) {
      return {
        async upsert(rows: Row[], options: { onConflict: string; ignoreDuplicates: boolean }) {
          assert.equal(options.ignoreDuplicates, true);
          if (table === "workout_sessions" && failSessions) {
            return { error: new Error("synthetic connection loss") };
          }
          const keys = options.onConflict.split(",");
          for (const row of rows) {
            const existing = tables[table].some((other) => keys.every((key) => row[key] === other[key]));
            if (!existing) tables[table].push({ ...row });
          }
          return { error: null };
        },
        update(patch: Row) {
          return {
            eq(key: string, id: string) {
              return {
                async is(day: string, empty: null) {
                  for (const row of tables[table]) {
                    if (row[key] === id && row[day] === empty) Object.assign(row, patch);
                  }
                  return { error: null };
                },
              };
            },
          };
        },
      };
    },
  } as unknown as SupabaseClient;

  const entries = new Map<string, string>(
    Object.entries(fixture).map(([k, v]) => ["nextset:" + k, JSON.stringify(v)]),
  );
  const windowBefore = Object.getOwnPropertyDescriptor(globalThis, "window");
  const storageBefore = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "window", { configurable: true, value: {} });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => entries.get(k) ?? null,
      setItem: (k: string, v: string) => entries.set(k, v),
    },
  });
  try {
    const sync = () => migrateLocalIntoSupabase(client, ids.user, { fillMissingScheduleDays: true });
    await assert.rejects(sync, /synthetic connection loss/);
    assert.equal(tables.routines.length, 1);
    assert.equal(entries.has("nextset:supabaseMigrated"), false);
    failSessions = false;
    await sync();
    tables.routines[0].name = "cloud edited";
    await sync();
    assert.equal(tables.routines.length, 1);
    assert.equal(tables.routines[0].name, "cloud edited");
    assert.equal(tables.workout_sessions.length, 1);
    assert.equal(tables.workout_sessions[0].routine_id, tables.routines[0].id);
    assert.equal(tables.weight_logs.length, 1);
    assert.equal(tables.weight_logs[0].weight, 65);
    assert.equal(tables.weekly_schedules[0].monday, "cloud");
    assert.equal(tables.weekly_schedules[0].tuesday, tables.routines[0].id);
    assert.equal(entries.get("nextset:supabaseMigrated"), "true");
    assert.notEqual(
      await guestMigrationId(ids.user, "session", ids.session),
      await guestMigrationId(ids.routine, "session", ids.session),
    );
  } finally {
    if (windowBefore) Object.defineProperty(globalThis, "window", windowBefore);
    else Reflect.deleteProperty(globalThis, "window");
    if (storageBefore) Object.defineProperty(globalThis, "localStorage", storageBefore);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
