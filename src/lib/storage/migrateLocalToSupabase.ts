import type { SupabaseClient } from "@supabase/supabase-js";
import { SCHEDULE_DAYS } from "../nextsetBackup";
import { workoutSessionVolume } from "../workoutStats";
import { STORAGE_SUPABASE_MIGRATED } from "../storageKeys";
import { readLocalGuestSnapshot } from "./readLocalSnapshot";

export type MigrateLocalOptions = {
  /** Only fill days without a cloud assignment. */
  fillMissingScheduleDays: boolean;
};

/** Derive stable account-scoped UUIDs without retaining browser-side mapping state. */
export async function guestMigrationId(
  userId: string,
  kind: "routine" | "session" | "weight",
  sourceId: string,
): Promise<string> {
  const source = new TextEncoder().encode(JSON.stringify(["nextset-guest-v2", userId, kind, sourceId]));
  const data = new Uint8Array(await crypto.subtle.digest("SHA-256", source)).slice(0, 16);
  data[6] = (data[6] & 0x0f) | 0x80; // UUID v8, RFC variant
  data[8] = (data[8] & 0x3f) | 0x80;
  const hex = Array.from(data, (b) => b.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

async function insertMissing(
  client: SupabaseClient,
  table: string,
  rows: object[],
  onConflict = "id",
) {
  for (let i = 0; i < rows.length; i += 100) {
    const { error } = await client.from(table).upsert(rows.slice(i, i + 100), {
      onConflict,
      ignoreDuplicates: true,
    });
    if (error) throw error;
  }
}

/** Resumable additive migration: retry fills missing rows without overwriting edits. */
export async function migrateLocalIntoSupabase(
  client: SupabaseClient,
  userId: string,
  options: MigrateLocalOptions,
): Promise<void> {
  const local = readLocalGuestSnapshot();
  const routines = await Promise.all(local.routines.map(async (r) => ({
    sourceId: r.id,
    row: {
      id: await guestMigrationId(userId, "routine", r.id),
      user_id: userId,
      name: r.name,
      exercises: r.exercises,
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    },
  })));
  const idMap = new Map(routines.map(({ sourceId, row }) => [sourceId, row.id]));
  await insertMissing(client, "routines", routines.map(({ row }) => row));

  await insertMissing(client, "workout_sessions", await Promise.all(local.workoutSessions.map(async (s) => ({
    id: await guestMigrationId(userId, "session", s.id),
    user_id: userId,
    routine_id: idMap.get(s.routineId) ?? null,
    routine_name: s.routineName,
    date: s.date,
    exercises: s.exercises,
    total_volume: workoutSessionVolume(s),
    completed_at: s.completedAt,
  }))));

  await insertMissing(client, "weight_logs", await Promise.all(local.weightLogs.map(async (l) => ({
    id: await guestMigrationId(userId, "weight", l.id),
    user_id: userId,
    date: l.date,
    weight: l.weight,
    created_at: l.createdAt,
    updated_at: l.updatedAt,
  }))), "user_id,date");

  if (options.fillMissingScheduleDays) {
    const assigned = SCHEDULE_DAYS.flatMap((day) => {
      const routineId = idMap.get(local.weeklySchedule[day] ?? "");
      return routineId ? [{ day, routineId }] : [];
    });
    if (assigned.length) {
      await insertMissing(client, "weekly_schedules", [{ user_id: userId }], "user_id");
      for (const { day, routineId } of assigned) {
        const { error } = await client
          .from("weekly_schedules")
          .update({ [day]: routineId, updated_at: new Date().toISOString() })
          .eq("user_id", userId)
          .is(day, null);
        if (error) throw error;
      }
    }
  }

  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_SUPABASE_MIGRATED, "true");
  }
}
