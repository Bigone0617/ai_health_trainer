import type { Routine, WeeklySchedule, WorkoutSession, WeightLog } from "../types";

export type WorkoutDataBundle = {
  routines: Routine[];
  weeklySchedule: WeeklySchedule;
  workoutSessions: WorkoutSession[];
  weightLogs: WeightLog[];
};

export type WorkoutCore = Omit<WorkoutDataBundle, "workoutSessions"> & {
  hasCloudHistory: boolean;
};

export type WorkoutStoragePort = {
  loadCore(): Promise<WorkoutCore>;
  loadWorkoutSessions(since?: string): Promise<WorkoutSession[]>;
  seedRoutines(routines: Routine[]): Promise<void>;
  seedSchedule(schedule: WeeklySchedule): Promise<void>;
  upsertRoutines(routines: Routine[]): Promise<void>;
  deleteRoutine(id: string): Promise<void>;
  saveWeeklySchedule(schedule: WeeklySchedule): Promise<void>;
  patchSchedule(schedule: WeeklySchedule): Promise<void>;
  upsertWeightLog(log: WeightLog): Promise<WeightLog>;
  deleteWeightLog(id: string): Promise<void>;
  commitWorkout(session: WorkoutSession): Promise<{ session: WorkoutSession; routine: Routine | null }>;
  replaceRoutinesAndSchedule(routines: Routine[], schedule: WeeklySchedule): Promise<void>;
  replaceAll(data: WorkoutDataBundle): Promise<void>;
  resetAll(): Promise<void>;
};
