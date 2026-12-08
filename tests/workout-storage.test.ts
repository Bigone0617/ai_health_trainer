import assert from "node:assert/strict";
import test from "node:test";
import { createLocalWorkoutStorage } from "../src/lib/storage/localStorageAdapter";
import { computeProgressiveOverload } from "../src/lib/progressiveOverload";
import type { Routine, WorkoutExerciseLog, WorkoutSession } from "../src/lib/types";

test("partial, complete, retry and stale-device workouts preserve history and progress once", async () => {
  const items = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
  }});
  const date = "2026-12-08";
  const completedAt = date + "T10:00:00.000Z";
  const ex = { id: "e", name: "합성 운동", sets: 2, order: 0, targetWeight: 20, targetReps: 8, incrementWeight: 2 };
  const routine: Routine = { id: "r", name: "합성 루틴", createdAt: completedAt, updatedAt: completedAt, exercises: [ex] };
  const log: WorkoutExerciseLog = { routineExerciseId: ex.id, name: ex.name, targetSets: 2,
    targetWeight: 20, targetReps: 8, incrementWeight: 2, successful: false, nextTargetWeight: 20,
    sets: [1, 2].map((setNumber) => ({ setNumber, targetWeight: 20, targetReps: 8, actualWeight: 20, actualReps: 8 })) };
  const session = (id: string, entry: WorkoutExerciseLog): WorkoutSession => ({
    id, routineId: routine.id, routineName: routine.name, completedAt, date, exercises: [entry],
  });
  const partial = { ...log, sets: [log.sets[1]] };
  assert.equal(computeProgressiveOverload({ ...log, sets: [] }).successful, false);
  assert.equal(computeProgressiveOverload(partial).successful, false);
  const first = createLocalWorkoutStorage();
  const staleTab = createLocalWorkoutStorage();
  await first.upsertRoutines([routine]);
  assert.equal((await first.commitWorkout(session("one", partial))).session.exercises[0].sets[0].setNumber, 2);
  const second = session("two", log);
  assert.equal((await first.commitWorkout(second)).routine?.exercises[0].targetWeight, 22);
  assert.equal((await staleTab.commitWorkout(second)).routine?.exercises[0].targetWeight, 22);
  assert.equal((await staleTab.commitWorkout(session("three", log))).session.exercises[0].successful, false);
  assert.deepEqual((await first.loadWorkoutSessions()).map((row) => row.id).sort(), ["one", "three", "two"]);
});
