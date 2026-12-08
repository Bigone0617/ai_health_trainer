import type { SupabaseClient } from "@supabase/supabase-js";
import type { Routine, RoutineExercise } from "../types";
import type { WeeklySchedule, WorkoutSession, WeightLog } from "../types";
import type { WorkoutStoragePort, WorkoutCore } from "./types";
import { workoutSessionVolume } from "../workoutStats";

type RoutineRow = {
  id: string;
  user_id: string;
  name: string;
  exercises: unknown;
  created_at: string;
  updated_at: string;
};

type WeeklyRow = {
  id: string;
  user_id: string;
  monday: string | null;
  tuesday: string | null;
  wednesday: string | null;
  thursday: string | null;
  friday: string | null;
  saturday: string | null;
  sunday: string | null;
};

type SessionRow = {
  id: string;
  user_id: string;
  routine_id: string | null;
  routine_name: string;
  date: string;
  exercises: unknown;
  total_volume: number;
  completed_at: string;
  created_at: string;
};

type WeightRow = {
  id: string;
  user_id: string;
  date: string;
  weight: number;
  created_at: string;
  updated_at: string;
};

const DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

function rowToRoutine(row: RoutineRow): Routine {
  return {
    id: row.id,
    name: row.name,
    exercises: (row.exercises as RoutineExercise[]) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function weeklyRowToSchedule(row: WeeklyRow | null): WeeklySchedule {
  if (!row) return {};
  const s: WeeklySchedule = {};
  for (const d of DAYS) {
    const v = row[d];
    s[d] = v ?? null;
  }
  return s;
}

function sessionRowToSession(row: SessionRow): WorkoutSession {
  return {
    id: row.id,
    routineId: row.routine_id ?? "",
    routineName: row.routine_name,
    date: row.date,
    exercises: (row.exercises as WorkoutSession["exercises"]) ?? [],
    completedAt: row.completed_at,
  };
}

function weightRowToLog(row: WeightRow): WeightLog {
  return {
    id: row.id,
    date: row.date,
    weight: Number(row.weight),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function routineToRow(routine: Routine) {
  return { id: routine.id, name: routine.name, exercises: routine.exercises,
    created_at: routine.createdAt, updated_at: routine.updatedAt };
}

function sessionToRow(session: WorkoutSession) {
  return { id: session.id, routine_id: session.routineId || null, routine_name: session.routineName,
    date: session.date, exercises: session.exercises, completed_at: session.completedAt,
    total_volume: workoutSessionVolume(session) };
}

const PAGE_SIZE = 200;

export function createSupabaseWorkoutStorage(
  client: SupabaseClient,
  userId: string
): WorkoutStoragePort {
  return {
    async loadCore(): Promise<WorkoutCore> {
      const [r, w, wl, history] = await Promise.all([
        client.from("routines").select("*").eq("user_id", userId).order("updated_at", { ascending: false }),
        client.from("weekly_schedules").select("*").eq("user_id", userId).maybeSingle(),
        client.from("weight_logs").select("*").eq("user_id", userId).order("date", { ascending: false }),
        client.from("workout_sessions").select("id").eq("user_id", userId).limit(1),
      ]);
      for (const result of [r, w, wl, history]) if (result.error) throw result.error;
      return {
        routines: (r.data as RoutineRow[] | null)?.map(rowToRoutine) ?? [],
        weeklySchedule: weeklyRowToSchedule(w.data as WeeklyRow | null),
        weightLogs: (wl.data as WeightRow[] | null)?.map(weightRowToLog) ?? [],
        hasCloudHistory: Boolean(history.data?.length),
      };
    },

    async loadWorkoutSessions(since) {
      const sessions: WorkoutSession[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        let query = client.from("workout_sessions").select("*").eq("user_id", userId);
        if (since) query = query.gte("date", since);
        const { data, error } = await query.order("completed_at", { ascending: false })
          .order("id", { ascending: false }).range(offset, offset + PAGE_SIZE - 1);
        if (error) throw error;
        const rows = (data ?? []) as SessionRow[];
        sessions.push(...rows.map(sessionRowToSession));
        if (rows.length < PAGE_SIZE) return sessions;
      }
    },

    async seedRoutines(routines) {
      const { error } = await client.from("routines").upsert(
        routines.map((routine) => ({ ...routineToRow(routine), user_id: userId })),
        { onConflict: "id", ignoreDuplicates: true }
      );
      if (error) throw error;
    },

    async seedSchedule(schedule) {
      const { error } = await client.from("weekly_schedules").upsert(
        { user_id: userId, ...schedule }, { onConflict: "user_id", ignoreDuplicates: true }
      );
      if (error) throw error;
    },

    async upsertRoutines(routines) {
      if (!routines.length) return;
      const { error } = await client.from("routines").upsert(
        routines.map((routine) => ({ ...routineToRow(routine), user_id: userId })), { onConflict: "id" }
      );
      if (error) throw error;
    },

    async deleteRoutine(id) {
      const { error } = await client.from("routines").delete().eq("user_id", userId).eq("id", id);
      if (error) throw error;
    },

    async saveWeeklySchedule(schedule) {
      await this.patchSchedule(Object.fromEntries(DAYS.map((day) => [day, schedule[day] ?? null])));
    },

    async patchSchedule(schedule) {
      const { error } = await client.from("weekly_schedules").upsert({
        user_id: userId, ...schedule, updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
      if (error) throw error;
    },

    async upsertWeightLog(log) {
      const { data, error } = await client.from("weight_logs").upsert({
        user_id: userId, date: log.date, weight: log.weight, updated_at: log.updatedAt,
      }, { onConflict: "user_id,date" }).select().single();
      if (error) throw error;
      return weightRowToLog(data as WeightRow);
    },

    async deleteWeightLog(id) {
      const { error } = await client.from("weight_logs").delete().eq("user_id", userId).eq("id", id);
      if (error) throw error;
    },

    async commitWorkout(session) {
      const { data, error } = await client.rpc("nextset_commit_workout", { p_session: sessionToRow(session) });
      if (error) throw error;
      const saved = data as { session: SessionRow; routine: RoutineRow | null };
      return { session: sessionRowToSession(saved.session), routine: saved.routine ? rowToRoutine(saved.routine) : null };
    },

    async replaceAll(data) {
      const { error } = await client.rpc("nextset_replace_data", {
        p_routines: data.routines.map(routineToRow),
        p_schedule: data.weeklySchedule,
        p_sessions: data.workoutSessions.map(sessionToRow),
        p_weights: data.weightLogs.map((log) => ({
          id: log.id, date: log.date, weight: log.weight, created_at: log.createdAt, updated_at: log.updatedAt,
        })),
      });
      if (error) throw error;
    },

    async replaceRoutinesAndSchedule(routines, schedule) {
      const { error } = await client.rpc("nextset_replace_data", {
        p_routines: routines.map(routineToRow), p_schedule: schedule, p_sessions: null, p_weights: null,
      });
      if (error) throw error;
    },

    async resetAll() {
      await this.replaceAll({ routines: [], weeklySchedule: {}, workoutSessions: [], weightLogs: [] });
    },
  };
}
