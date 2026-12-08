import type { NextSetExport } from "./types";

export const SCHEDULE_DAYS = [
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
] as const;

type Obj = Record<string, unknown>;
const object = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const uuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const number = (v: unknown, min = 0): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= min;
const integer = (v: unknown, min = 0): v is number => number(v, min) && Number.isInteger(v);
const date = (v: unknown): v is string => {
  if (!text(v) || !/^\d{4}-\d\d-\d\d$/.test(v) || v.startsWith("0000-")) return false;
  const d = new Date(v + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
const timestamp = (v: unknown) =>
  text(v) && date(v.slice(0, 10)) && /^\d{4}-\d\d-\d\dT.+(?:Z|[+-]\d\d:\d\d)$/i.test(v) &&
  Number.isFinite(Date.parse(v));

function uniqueObjects(value: unknown, key: string, check: (o: Obj) => boolean): value is Obj[] {
  if (!Array.isArray(value)) return false;
  const seen = new Set<unknown>();
  return value.every((row: unknown) => {
    if (!object(row) || !check(row)) return false;
    const raw = row[key];
    const k = key === "id" && typeof raw === "string" ? raw.toLowerCase() : raw;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const routineExercise = (ex: Obj) =>
  uuid(ex.id) && text(ex.name) && integer(ex.sets, 1) && integer(ex.targetReps, 1) &&
  number(ex.targetWeight) && number(ex.incrementWeight) && integer(ex.order);
const setLog = (set: Obj) =>
  integer(set.setNumber, 1) && integer(set.targetReps, 1) && number(set.targetWeight) &&
  // Old app versions allowed fractional actual reps. Keep those backups restorable.
  number(set.actualReps) && number(set.actualWeight);
const exerciseLog = (ex: Obj) =>
  uuid(ex.routineExerciseId) && text(ex.name) && integer(ex.targetSets, 1) &&
  integer(ex.targetReps, 1) && number(ex.targetWeight) && number(ex.incrementWeight) &&
  typeof ex.successful === "boolean" && number(ex.nextTargetWeight) &&
  uniqueObjects(ex.sets, "setNumber", setLog) &&
  ex.sets.every((s) => (s.setNumber as number) <= (ex.targetSets as number));

/** Validate before any writes, including all nested fields and required collections. */
export function parseNextSetBackup(json: string): NextSetExport {
  const fail = (field: string): never => {
    throw new Error(`백업 파일의 ${field} 형식이 올바르지 않아요.`);
  };
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return fail("JSON");
  }
  if (!object(raw) || raw.version !== 1 || !timestamp(raw.exportedAt)) return fail("버전 또는 내보낸 날짜");
  if (!uniqueObjects(raw.routines, "id", (r) =>
    uuid(r.id) && text(r.name) && timestamp(r.createdAt) && timestamp(r.updatedAt) &&
    uniqueObjects(r.exercises, "id", routineExercise))) return fail("루틴");
  if (!object(raw.weeklySchedule)) return fail("주간 스케줄");
  const routineIds = new Set(raw.routines.map((r) => r.id));
  for (const [day, id] of Object.entries(raw.weeklySchedule)) {
    if (!SCHEDULE_DAYS.some((d) => d === day) || (id !== null && (!uuid(id) || !routineIds.has(id)))) {
      return fail("주간 스케줄");
    }
  }
  if (!uniqueObjects(raw.workoutSessions, "id", (s) =>
    uuid(s.id) && (uuid(s.routineId) || s.routineId === "") && text(s.routineName) && date(s.date) &&
    timestamp(s.completedAt) && uniqueObjects(s.exercises, "routineExerciseId", exerciseLog))) {
    return fail("운동 기록");
  }
  if (!uniqueObjects(raw.weightLogs, "id", (l) =>
    uuid(l.id) && date(l.date) && number(l.weight, Number.MIN_VALUE) &&
    timestamp(l.createdAt) && timestamp(l.updatedAt))) return fail("체중 기록");
  if (new Set(raw.weightLogs.map((l) => l.date)).size !== raw.weightLogs.length) return fail("체중 기록 날짜");

  // A deleted routine must not block importing its historical sessions.
  const payload = raw as unknown as NextSetExport;
  return {
    ...payload,
    workoutSessions: payload.workoutSessions.map((s) =>
      routineIds.has(s.routineId) ? s : { ...s, routineId: "" }),
  };
}
