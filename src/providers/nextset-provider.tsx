"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { computeProgressiveOverload } from "@/lib/progressiveOverload";
import { createLocalWorkoutStorage, createSupabaseWorkoutStorage, type WorkoutStoragePort } from "@/lib/storage";
import type { WorkoutCore } from "@/lib/storage/types";
import { hasLocalWorkoutBundle, updateLocalWorkoutBundle } from "@/lib/storage/localPersistence";
import { formatLocalDate } from "@/lib/dateUtils";
import { parseNextSetBackup } from "@/lib/nextsetBackup";
import {
  buildDefaultScheduleIfApplicable, clearBundledDefaultDismissed,
  dismissBundledDefaultRoutineName, mergeBundledDefaultRoutines,
} from "@/lib/defaultRoutinesMerge";
import { createSampleRoutines, createSampleSchedule, createSampleWeightLog } from "@/lib/sampleData";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabasePublicConfigured } from "@/lib/supabase/publicEnv";
import { useAsyncLoading } from "@/providers/async-loading-provider";
import { useAuth } from "@/providers/auth-provider";
import type { Routine, ScheduleDayKey, WorkoutExerciseLog,
  WorkoutSession, WorkoutSetLog, NextSetExport } from "@/lib/types";

export type WorkoutCompletionExerciseInput = Pick<WorkoutExerciseLog,
  "routineExerciseId" | "name" | "targetSets" | "targetReps" | "targetWeight" | "incrementWeight"> & {
  sets: WorkoutSetLog[];
};

export type WorkoutCompletionSummaryItem = {
  name: string;
  previousTarget: number;
  nextTarget: number;
  increased: boolean;
  reason: string;
};

type WorkoutCompletionInput = {
  completionId: string;
  routineId: string;
  date: string;
  exercises: WorkoutCompletionExerciseInput[];
};

type NextSetContextValue = WorkoutCore & {
  ready: boolean;
  historyReady: boolean;
  workoutSessions: WorkoutSession[];
  upsertRoutine: (routine: Routine) => Promise<boolean>;
  deleteRoutine: (id: string) => Promise<boolean>;
  duplicateRoutine: (id: string) => Promise<boolean>;
  setScheduleDay: (day: ScheduleDayKey, routineId: string | null) => Promise<boolean>;
  upsertWeightForDate: (date: string, weight: number) => Promise<boolean>;
  deleteWeightLog: (id: string) => Promise<boolean>;
  completeWorkout: (args: WorkoutCompletionInput) => Promise<{
    session: WorkoutSession; summary: WorkoutCompletionSummaryItem[];
  }>;
  resetAllData: () => Promise<void>;
  applyDefaultRoutinesAndSchedule: () => Promise<void>;
  exportJson: () => Promise<string>;
  importJson: (json: string) => Promise<void>;
  reloadFromStorage: () => Promise<void>;
};

const emptyCore: WorkoutCore = { routines: [], weeklySchedule: {}, weightLogs: [], hasCloudHistory: false };
const NextSetContext = createContext<NextSetContextValue | null>(null);
const newId = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();

async function seedGuest() {
  if (hasLocalWorkoutBundle()) return;
  await updateLocalWorkoutBundle((data) => {
    if (hasLocalWorkoutBundle()) return { next: data, result: undefined };
    const routines = createSampleRoutines();
    return { next: { routines, weeklySchedule: createSampleSchedule(routines),
      workoutSessions: [], weightLogs: [createSampleWeightLog()] }, result: undefined };
  });
}

async function stableDefaultId(owner: string, name: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`nextset:default:${owner}:${name}`));
  const h = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function loadCore(storage: WorkoutStoragePort, owner: string | null) {
  if (!owner) await seedGuest();
  let data = await storage.loadCore();
  const merged = mergeBundledDefaultRoutines(data.routines);
  if (merged.changed) {
    const added = merged.next.slice(data.routines.length);
    await storage.seedRoutines(owner ? await Promise.all(added.map(async (r) =>
      ({ ...r, id: await stableDefaultId(owner, r.name) })
    )) : added);
    data = await storage.loadCore();
  }
  if (Object.keys(data.weeklySchedule).length === 0) {
    const schedule = buildDefaultScheduleIfApplicable(data.routines, data.weeklySchedule);
    if (schedule) {
      await storage.seedSchedule(schedule);
      data = await storage.loadCore();
    }
  }
  return data;
}

function recentDate() {
  const day = new Date();
  day.setDate(day.getDate() - 10);
  return formatLocalDate(day);
}

function mergeSessions(previous: WorkoutSession[], added: WorkoutSession[]) {
  const byId = new Map(previous.map((session) => [session.id, session]));
  for (const session of added) byId.set(session.id, session);
  return Array.from(byId.values()).sort((a, b) =>
    b.completedAt.localeCompare(a.completedAt) || b.id.localeCompare(a.id));
}

export function NextSetProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const runWithLoading = useAsyncLoading();
  const { user, loading: authLoading } = useAuth();
  const owner = user?.id ?? null;
  const storage = useMemo(() => {
    if (authLoading) return null;
    if (!owner) return createLocalWorkoutStorage();
    return isSupabasePublicConfigured() ? createSupabaseWorkoutStorage(createSupabaseBrowserClient(), owner) : null;
  }, [authLoading, owner]);

  const [core, setCore] = useState<{ storage: WorkoutStoragePort; data: WorkoutCore } | null>(null);
  const [history, setHistory] = useState<{ storage: WorkoutStoragePort; sessions: WorkoutSession[]; full: boolean } | null>(null);
  const [failure, setFailure] = useState<{ message: string; retry: () => void } | null>(null);
  const [historyRetry, setHistoryRetry] = useState(0);
  const historyGeneration = useRef(0);
  const generation = useRef(0);
  const activeStorage = useRef<WorkoutStoragePort | null>(null);

  const reloadFromStorage = useCallback(async function reload() {
    if (!storage) return;
    const ticket = ++generation.current;
    setFailure(null);
    try {
      const data = await loadCore(storage, owner);
      if (generation.current !== ticket || activeStorage.current !== storage) return;
      setCore({ storage, data });
      setHistory(null);
      setHistoryRetry((count) => count + 1);
    } catch (error) {
      if (generation.current === ticket && activeStorage.current === storage) {
        setFailure({ message: "데이터를 불러오지 못했어요. 기존 기록은 지우지 않았어요.",
          retry: () => { void reload().catch(() => {}); } });
      }
      throw error;
    }
  }, [storage, owner]);

  useEffect(() => {
    let cancelled = false;
    activeStorage.current = storage;
    queueMicrotask(() => {
      if (!cancelled) void reloadFromStorage().catch(() => {});
    });
    return () => { cancelled = true; activeStorage.current = null; };
  }, [storage, reloadFromStorage]);

  const ready = storage !== null && core?.storage === storage;
  const onHistory = pathname === "/history" || pathname.startsWith("/history/");
  const needsRecent = pathname === "/workout/today";
  useEffect(() => {
    if (!storage || !ready || (!onHistory && !needsRecent)) return;
    let cancelled = false;
    const currentStart = recentDate();
    const ticket = historyGeneration.current;
    void storage.loadWorkoutSessions(onHistory ? undefined : currentStart).then((sessions) => {
      if (cancelled || historyGeneration.current !== ticket) return;
      setHistory((previous) => {
        if (previous?.storage !== storage) return { storage, sessions, full: onHistory };
        const fetched = new Set(sessions.map((session) => session.id));
        const preserve = previous.sessions.filter((s) => !fetched.has(s.id) &&
          (!onHistory || s.completedAt > (sessions[0]?.completedAt ?? "")));
        return { storage, sessions: mergeSessions(preserve, sessions), full: previous.full || onHistory };
      });
    }).catch(() => {
      if (!cancelled) setFailure({ message: "운동 기록 일부를 불러오지 못했어요.",
        retry: () => { setFailure(null); setHistoryRetry((count) => count + 1); } });
    });
    return () => { cancelled = true; };
  }, [storage, ready, onHistory, historyRetry, needsRecent]);

  const data = ready ? core.data : emptyCore;
  const workoutSessions = history?.storage === storage && history ? history.sessions : [];
  const historyReady = ready && history?.storage === storage && history?.full === true;

  const update = useCallback((change: (data: WorkoutCore) => WorkoutCore) => {
    setCore((previous) => previous && previous.storage === storage ? { storage, data: change(previous.data) } : previous);
  }, [storage]);

  const safeWrite = useCallback(async function write(job: () => Promise<void>, message = "변경 사항을 저장하는 중…"): Promise<boolean> {
    if (!storage || activeStorage.current !== storage) return false;
    setFailure(null);
    try {
      await runWithLoading(message, job);
      return true;
    } catch {
      if (activeStorage.current === storage) setFailure({
        message: "저장에 실패했어요. 변경 사항을 다시 저장해 주세요.",
        retry: () => { void write(job, message); },
      });
      return false;
    }
  }, [storage, runWithLoading]);

  const upsertRoutine = useCallback((routine: Routine) => safeWrite(async () => {
    await storage!.upsertRoutines([routine]);
    update((prev) => ({ ...prev, routines: [...prev.routines.filter((r) => r.id !== routine.id), routine] }));
  }, "루틴을 저장하는 중…"), [storage, update, safeWrite]);

  const deleteRoutine = useCallback((id: string) => safeWrite(async () => {
    await storage!.deleteRoutine(id);
    const removed = data.routines.find((r) => r.id === id);
    if (removed) dismissBundledDefaultRoutineName(removed.name);
    update((prev) => ({ ...prev, routines: prev.routines.filter((r) => r.id !== id),
      weeklySchedule: Object.fromEntries(Object.entries(prev.weeklySchedule).map(([day, r]) => [day, r === id ? null : r])) }));
  }, "루틴을 삭제하는 중…"), [storage, update, safeWrite, data.routines]);

  const duplicateRoutine = useCallback(async (id: string) => {
    const source = data.routines.find((routine) => routine.id === id);
    if (!source) return false;
    const time = nowIso();
    return upsertRoutine({ ...source, id: newId(), name: `${source.name} (복사)`, createdAt: time,
      updatedAt: time, exercises: source.exercises.map((exercise) => ({ ...exercise, id: newId() })) });
  }, [data.routines, upsertRoutine]);

  const setScheduleDay = useCallback((day: ScheduleDayKey, routineId: string | null) => safeWrite(async () => {
    await storage!.patchSchedule({ [day]: routineId });
    update((prev) => ({ ...prev, weeklySchedule: { ...prev.weeklySchedule, [day]: routineId } }));
  }, "스케줄을 저장하는 중…"), [storage, update, safeWrite]);

  const upsertWeightForDate = useCallback((date: string, weight: number) => safeWrite(async () => {
    const t = nowIso();
    const saved = await storage!.upsertWeightLog({ id: newId(), date, weight, createdAt: t, updatedAt: t });
    update((prev) => ({ ...prev, weightLogs: [...prev.weightLogs.filter((l) => l.date !== date), saved] }));
  }, "체중을 저장하는 중…"), [storage, update, safeWrite]);

  const deleteWeightLog = useCallback((id: string) => safeWrite(async () => {
    await storage!.deleteWeightLog(id);
    update((prev) => ({ ...prev, weightLogs: prev.weightLogs.filter((l) => l.id !== id) }));
  }, "체중 기록을 삭제하는 중…"), [storage, update, safeWrite]);

  const completeWorkout = useCallback(async ({ completionId, date, routineId, exercises }: WorkoutCompletionInput) => {
    if (!storage || activeStorage.current !== storage) throw new Error("저장소를 사용할 수 없어요.");
    if (!exercises.length || exercises.some((e) => e.sets.length === 0)) throw new Error("완료한 세트가 없어요.");
    const routine = data.routines.find((r) => r.id === routineId);
    if (!routine) throw new Error("루틴을 찾을 수 없어요.");
    const result = await runWithLoading("운동 기록을 저장하는 중…", () => storage.commitWorkout({ id: completionId, routineId, routineName: routine.name, date,
      completedAt: nowIso(), exercises: exercises.map((e) => {
        const { successful, nextTargetWeight } = computeProgressiveOverload(e);
        return { ...e, successful, nextTargetWeight };
      }) }));
    if (activeStorage.current !== storage) throw new Error("계정이 바뀌었어요.");
    update((prev) => ({ ...prev, hasCloudHistory: true,
      routines: prev.routines.map((r) => r.id === result.routine?.id ? result.routine : r) }));
    setHistory((prev) => ({ storage, full: prev?.storage === storage && prev.full,
      sessions: mergeSessions(prev?.storage === storage ? prev.sessions : [], [result.session]) }));
    return { session: result.session, summary: result.session.exercises.map((e) => ({
      name: e.name, previousTarget: e.targetWeight, nextTarget: e.nextTargetWeight, increased: e.successful,
      reason: !e.successful && (e.nextTargetWeight !== e.targetWeight || computeProgressiveOverload(e).successful)
        ? "최신 루틴의 목표 무게를 유지했어요." : computeProgressiveOverload(e).reason,
    })) };
  }, [storage, data.routines, update, runWithLoading]);

  const resetAllData = useCallback(async () => {
    if (!storage) throw new Error("저장소를 사용할 수 없어요.");
    await runWithLoading("데이터를 초기화하는 중…", () => storage.resetAll());
    historyGeneration.current++;
    update(() => emptyCore);
    setHistory({ storage, sessions: [], full: true });
  }, [storage, update, runWithLoading]);

  const applyDefaultRoutinesAndSchedule = useCallback(async () => {
    if (!storage) throw new Error("저장소를 사용할 수 없어요.");
    const routines = createSampleRoutines();
    const weeklySchedule = createSampleSchedule(routines);
    await runWithLoading("기본 루틴을 적용하는 중…", () => storage.replaceRoutinesAndSchedule(routines, weeklySchedule));
    clearBundledDefaultDismissed();
    update((prev) => ({ ...prev, routines, weeklySchedule }));
  }, [storage, update, runWithLoading]);

  const exportJson = useCallback(async () => {
    if (!storage || !ready) throw new Error("데이터를 아직 불러오지 못했어요.");
    const [{ routines, weeklySchedule, weightLogs }, workoutSessions] =
      await runWithLoading("백업 파일을 준비하는 중…", () => Promise.all([
        storage.loadCore(), storage.loadWorkoutSessions(),
      ]));
    const payload: NextSetExport = { version: 1, exportedAt: nowIso(), routines, weeklySchedule, workoutSessions, weightLogs };
    return JSON.stringify(payload, null, 2);
  }, [storage, ready, runWithLoading]);

  const importJson = useCallback(async (json: string) => {
    if (!storage || !ready) throw new Error("데이터를 아직 불러오지 못했어요.");
    const { routines, weeklySchedule, workoutSessions, weightLogs } = parseNextSetBackup(json);
    await runWithLoading("백업을 복원하는 중…", () =>
      storage.replaceAll({ routines, weeklySchedule, workoutSessions, weightLogs }));
    historyGeneration.current++;
    update(() => ({ routines, weeklySchedule, weightLogs, hasCloudHistory: workoutSessions.length > 0 }));
    setHistory({ storage, sessions: workoutSessions, full: true });
  }, [storage, ready, update, runWithLoading]);

  return (
    <NextSetContext.Provider value={{ ...data, ready, historyReady, workoutSessions,
      upsertRoutine, deleteRoutine, duplicateRoutine, setScheduleDay, upsertWeightForDate, deleteWeightLog,
      completeWorkout, resetAllData, applyDefaultRoutinesAndSchedule, exportJson, importJson, reloadFromStorage }}>
      {failure && (
        <div role="alert" className="mx-auto flex max-w-lg items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <span>{failure.message}</span>
          <button type="button" className="shrink-0 font-semibold underline" onClick={failure.retry}>다시 시도</button>
        </div>
      )}
      {children}
    </NextSetContext.Provider>
  );
}

export function useNextSet(): NextSetContextValue {
  const ctx = useContext(NextSetContext);
  if (!ctx) throw new Error("NextSetProvider가 필요합니다.");
  return ctx;
}
