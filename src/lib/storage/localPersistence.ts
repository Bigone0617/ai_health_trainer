import {
  STORAGE_ROUTINES,
  STORAGE_WEIGHT_LOGS,
  STORAGE_WEEKLY_SCHEDULE,
  STORAGE_WORKOUT_SESSIONS,
} from "../storageKeys";
import type {
  Routine,
  WeightLog,
  WeeklySchedule,
  WorkoutSession,
} from "../types";

import type { WorkoutDataBundle } from "./types";

const BUNDLE_KEY = "nextset:data:v2";

export function hasLocalWorkoutBundle(): boolean {
  return localStorage.getItem(BUNDLE_KEY) !== null ||
    localStorage.getItem(STORAGE_ROUTINES) !== null;
}

export function readLocalWorkoutBundle(): WorkoutDataBundle {
  const current = localStorage.getItem(BUNDLE_KEY);
  if (current !== null) return JSON.parse(current) as WorkoutDataBundle;
  return {
    routines: safeParse(localStorage.getItem(STORAGE_ROUTINES), []),
    weeklySchedule: safeParse(localStorage.getItem(STORAGE_WEEKLY_SCHEDULE), {}),
    workoutSessions: safeParse(localStorage.getItem(STORAGE_WORKOUT_SESSIONS), []),
    weightLogs: safeParse(localStorage.getItem(STORAGE_WEIGHT_LOGS), []),
  };
}

export function writeLocalWorkoutBundle(data: WorkoutDataBundle): void {
  localStorage.setItem(BUNDLE_KEY, JSON.stringify(data));
}

export async function updateLocalWorkoutBundle<T>(
  apply: (current: WorkoutDataBundle) => { next: WorkoutDataBundle; result: T }
): Promise<T> {
  const run = () => {
    const { next, result } = apply(readLocalWorkoutBundle());
    writeLocalWorkoutBundle(next);
    return result;
  };
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request(BUNDLE_KEY, run);
  }
  return run();
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadRoutines(): Routine[] {
  if (typeof window === "undefined") return [];
  return readLocalWorkoutBundle().routines;
}

export function saveRoutines(routines: Routine[]): void {
  writeLocalWorkoutBundle({ ...readLocalWorkoutBundle(), routines: routines });
}

export function loadWeeklySchedule(): WeeklySchedule {
  if (typeof window === "undefined") return {};
  return readLocalWorkoutBundle().weeklySchedule;
}

export function saveWeeklySchedule(schedule: WeeklySchedule): void {
  writeLocalWorkoutBundle({ ...readLocalWorkoutBundle(), weeklySchedule: schedule });
}

export function loadWorkoutSessions(): WorkoutSession[] {
  if (typeof window === "undefined") return [];
  return readLocalWorkoutBundle().workoutSessions;
}

export function saveWorkoutSessions(sessions: WorkoutSession[]): void {
  writeLocalWorkoutBundle({ ...readLocalWorkoutBundle(), workoutSessions: sessions });
}

export function loadWeightLogs(): WeightLog[] {
  if (typeof window === "undefined") return [];
  return readLocalWorkoutBundle().weightLogs;
}

export function saveWeightLogs(logs: WeightLog[]): void {
  writeLocalWorkoutBundle({ ...readLocalWorkoutBundle(), weightLogs: logs });
}
