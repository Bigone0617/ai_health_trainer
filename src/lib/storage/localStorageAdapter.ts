import type { WorkoutStoragePort, WorkoutDataBundle } from "./types";
import { readLocalWorkoutBundle, updateLocalWorkoutBundle } from "./localPersistence";
import { reconcileCompletedWorkout } from "../progressiveOverload";
import {
  STORAGE_DISMISSED_DEFAULT_ROUTINES,
  STORAGE_SUPABASE_MIGRATED,
  STORAGE_ROUTINES, STORAGE_WEEKLY_SCHEDULE, STORAGE_WEIGHT_LOGS, STORAGE_WORKOUT_SESSIONS,
} from "../storageKeys";

export function createLocalWorkoutStorage(): WorkoutStoragePort {
  const mutate = (change: (data: WorkoutDataBundle) => WorkoutDataBundle) =>
    updateLocalWorkoutBundle((data) => ({ next: change(data), result: undefined }));
  const reset: WorkoutDataBundle = { routines: [], weeklySchedule: {}, workoutSessions: [], weightLogs: [] };
  return {
    async loadCore() {
      const { routines, weeklySchedule, weightLogs, workoutSessions } = readLocalWorkoutBundle();
      return { routines, weeklySchedule, weightLogs, hasCloudHistory: workoutSessions.length > 0 };
    },
    async loadWorkoutSessions(since) {
      const { workoutSessions } = readLocalWorkoutBundle();
      return since ? workoutSessions.filter((session) => session.date >= since) : workoutSessions;
    },
    seedRoutines(routines) {
      return mutate((data) => ({ ...data, routines: [...data.routines,
        ...routines.filter((r) => !data.routines.some((old) => old.name === r.name))] }));
    },
    seedSchedule(schedule) {
      return mutate((data) => Object.keys(data.weeklySchedule).length === 0
        ? { ...data, weeklySchedule: schedule } : data);
    },
    upsertRoutines(routines) {
      const ids = new Set(routines.map((routine) => routine.id));
      return mutate((data) => ({ ...data, routines: [...data.routines.filter((r) => !ids.has(r.id)), ...routines] }));
    },
    deleteRoutine(id) {
      return mutate((data) => ({
        ...data,
        routines: data.routines.filter((routine) => routine.id !== id),
        weeklySchedule: Object.fromEntries(Object.entries(data.weeklySchedule).map(([day, value]) =>
          [day, value === id ? null : value]
        )),
      }));
    },
    saveWeeklySchedule(weeklySchedule) {
      return mutate((data) => ({ ...data, weeklySchedule }));
    },
    patchSchedule(patch) {
      return mutate((data) => ({ ...data, weeklySchedule: { ...data.weeklySchedule, ...patch } }));
    },
    upsertWeightLog(log) {
      return updateLocalWorkoutBundle((data) => {
        const existing = data.weightLogs.find((item) => item.date === log.date);
        const saved = existing ? { ...log, id: existing.id, createdAt: existing.createdAt } : log;
        return { next: { ...data, weightLogs: [...data.weightLogs.filter((item) => item.date !== log.date), saved] }, result: saved };
      });
    },
    deleteWeightLog(id) {
      return mutate((data) => ({ ...data, weightLogs: data.weightLogs.filter((item) => item.id !== id) }));
    },
    commitWorkout(session) {
      return updateLocalWorkoutBundle((data) => {
        const existing = data.workoutSessions.find((entry) => entry.id === session.id);
        const routine = data.routines.find((entry) => entry.id === (existing?.routineId ?? session.routineId));
        if (existing) return { next: data, result: { session: existing, routine: routine ?? null } };
        if (!routine) throw new Error("루틴을 찾을 수 없습니다.");
        const result = reconcileCompletedWorkout(session, routine);
        return { next: {
          ...data,
          routines: data.routines.map((entry) => entry.id === routine.id ? result.routine : entry),
          workoutSessions: [result.session, ...data.workoutSessions],
        }, result };
      });
    },
    replaceRoutinesAndSchedule(routines, weeklySchedule) {
      return mutate((data) => ({ ...data, routines, weeklySchedule }));
    },
    replaceAll(data) {
      return mutate(() => data);
    },
    async resetAll() {
      await mutate(() => reset);
      for (const key of [STORAGE_ROUTINES, STORAGE_WEEKLY_SCHEDULE, STORAGE_WEIGHT_LOGS, STORAGE_WORKOUT_SESSIONS]) {
        localStorage.removeItem(key);
      }
      localStorage.removeItem(STORAGE_DISMISSED_DEFAULT_ROUTINES);
      localStorage.removeItem(STORAGE_SUPABASE_MIGRATED);
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key?.startsWith("nextset:migrationUiResolved:")) localStorage.removeItem(key);
      }
    },
  };
}
