"use client";

import { LoadingIndicator } from "@/components/LoadingIndicator";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card } from "@/components/Card";
import { PageHeader } from "@/components/PageHeader";
import { Icon } from "@/components/Icon";
import { RestDurationDialog } from "@/components/RestDurationDialog";
import {
  formatLocalDate,
  formatShortDate,
  getScheduleDayKey,
} from "@/lib/dateUtils";
import {
  buildLastWeekSetsByExercise,
  findLastWeekWorkoutSession,
  formatLastWeekSetLine,
} from "@/lib/lastWeekWorkout";
import {
  cancelRestEndInServiceWorker,
  registerRestTimerServiceWorker,
  requestRestNotificationPermissionIfDefault,
  scheduleRestEndInServiceWorker,
  showRestEndedNotification,
} from "@/lib/restEndNotification";
import { collectCompletedExercises } from "@/lib/collectCompletedExercises";
import { loadRestSeconds } from "@/lib/restTimerSettings";
import { useWorkoutScrollRestore } from "@/lib/useWorkoutScrollRestore";
import {
  clearWorkoutScrollAnchor,
  hasAnySetChecked,
} from "@/lib/workoutScrollStorage";
import type { Routine, RoutineExercise } from "@/lib/types";
import {
  clearRestTimerState,
  clearWorkoutDraft,
  loadRestTimerState,
  loadWorkoutDraft,
  saveRestTimerState,
  saveWorkoutDraft,
} from "@/lib/workoutDraftStorage";
import {
  useNextSet,
  type WorkoutCompletionSummaryItem,
} from "@/providers/nextset-provider";

function sortExercises(exercises: RoutineExercise[]): RoutineExercise[] {
  return [...exercises].sort((a, b) => a.order - b.order);
}

type SetInput = { actualWeight: string; actualReps: string };

function buildInitialInputs(routine: Routine): Record<string, SetInput[]> {
  const next: Record<string, SetInput[]> = {};
  for (const ex of sortExercises(routine.exercises)) {
    next[ex.id] = Array.from({ length: ex.sets }, () => ({
      actualWeight: String(ex.targetWeight),
      actualReps: String(ex.targetReps),
    }));
  }
  return next;
}

function buildInitialChecks(routine: Routine): Record<string, boolean[]> {
  const next: Record<string, boolean[]> = {};
  for (const ex of sortExercises(routine.exercises)) {
    next[ex.id] = Array.from({ length: ex.sets }, () => false);
  }
  return next;
}

const REST_LAST_SECONDS_CHIME_SRC = "/audio/4second.mp3";
/** 휴식 종료 N초 전 알림음 (mp3 길이와 맞추면 자연스럽게 이어짐) */
const REST_CHIME_MS_BEFORE_END = 4000;

function formatRestClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function WorkoutRoutineInputs({
  routine,
  todayStr,
  onCompleted,
}: {
  routine: Routine;
  todayStr: string;
  onCompleted: (summary: WorkoutCompletionSummaryItem[]) => void;
}) {
  const { completeWorkout, workoutSessions } = useNextSet();

  const lastWeekSession = useMemo(
    () => findLastWeekWorkoutSession(workoutSessions, routine.id, todayStr),
    [workoutSessions, routine.id, todayStr]
  );

  const lastWeekSetsByExercise = useMemo(
    () => buildLastWeekSetsByExercise(lastWeekSession, routine),
    [lastWeekSession, routine]
  );
  const [initialDraft] = useState(() => loadWorkoutDraft(routine.id, todayStr, routine));
  const [inputs, setInputs] = useState(() => initialDraft?.inputs ?? buildInitialInputs(routine));
  const [setChecks, setSetChecks] = useState(() => initialDraft?.setChecks ?? buildInitialChecks(routine));
  const [completionId, setCompletionId] = useState(initialDraft?.completionId);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(
    initialDraft?.completionId ? "저장 결과를 확인하지 못했어요. 같은 기록을 다시 확인해 주세요." : null
  );
  const savingRef = useRef(false);
  const submittedRef = useRef(false);

  useEffect(() => {
    performance.clearMarks("nextset:workout-usable");
    performance.mark("nextset:workout-usable");
  }, []);
  const [restSession, setRestSession] = useState<{
    endsAt: number;
    totalSec: number;
  } | null>(() => loadRestTimerState(routine.id, todayStr));
  /** 타이머 UI를 주기적으로 다시 그리기 위한 틱(백그라운드 복귀 시에도 endsAt 기준으로 맞춤) */
  const [restTick, setRestTick] = useState(0);
  const [restEditorSeconds, setRestEditorSeconds] = useState<number | null>(null);
  const [restSaved, setRestSaved] = useState<number | null>(null);
  const restSessionRef = useRef(restSession);
  const hideAfterZeroRef = useRef(false);
  const hideRestTimeoutRef = useRef<number | null>(null);
  const restChimePlayedRef = useRef(false);
  const restChimeAudioRef = useRef<HTMLAudioElement | null>(null);
  const restEndNotifiedRef = useRef(false);
  const scrollInitRef = useRef(false);

  const workoutScrollEnabled = hasAnySetChecked(setChecks);

  useWorkoutScrollRestore(
    routine,
    todayStr,
    setChecks,
    workoutScrollEnabled
  );

  useEffect(() => {
    if (scrollInitRef.current) return;
    scrollInitRef.current = true;
    if (!hasAnySetChecked(setChecks)) {
      clearWorkoutScrollAnchor(routine.id, todayStr);
    }
  }, [routine.id, todayStr, setChecks]);

  const clearHideRestTimeout = useCallback(() => {
    if (hideRestTimeoutRef.current != null) {
      window.clearTimeout(hideRestTimeoutRef.current);
      hideRestTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    void registerRestTimerServiceWorker();
    const restored = loadRestTimerState(routine.id, todayStr);
    if (restored) {
      scheduleRestEndInServiceWorker(restored.endsAt);
    }
  }, [routine.id, todayStr]);

  useEffect(() => {
    restSessionRef.current = restSession;
  }, [restSession]);

  useEffect(() => {
    if (restSession) {
      saveRestTimerState(routine.id, todayStr, restSession);
    } else {
      clearRestTimerState(routine.id, todayStr);
    }
  }, [restSession, routine.id, todayStr]);

  void restTick;
  const restSecondsLeft =
    restSession === null
      ? null
      : Math.max(
          0,
          // eslint-disable-next-line react-hooks/purity -- 휴식 타이머는 시계 기준 남은 초
          Math.ceil((restSession.endsAt - Date.now()) / 1000)
        );
  const restTotal = restSession?.totalSec ?? 1;

  useEffect(() => {
    if (restSession === null) {
      clearHideRestTimeout();
      hideAfterZeroRef.current = false;
      restChimePlayedRef.current = false;
      restEndNotifiedRef.current = false;
      cancelRestEndInServiceWorker();
      return;
    }

    const tick = () => {
      setRestTick((n) => n + 1);
      const s = restSessionRef.current;
      if (!s) return;
      const now = Date.now();
      const msLeft = s.endsAt - now;
      if (
        msLeft > 0 &&
        msLeft <= REST_CHIME_MS_BEFORE_END &&
        !restChimePlayedRef.current
      ) {
        restChimePlayedRef.current = true;
        if (!restChimeAudioRef.current) {
          restChimeAudioRef.current = new Audio(REST_LAST_SECONDS_CHIME_SRC);
        }
        const a = restChimeAudioRef.current;
        a.currentTime = 0;
        void a.play().catch(() => {});
      }
      const left = Math.max(0, Math.ceil((s.endsAt - now) / 1000));
      if (left <= 0) {
        if (!restEndNotifiedRef.current) {
          restEndNotifiedRef.current = true;
          void showRestEndedNotification(s.endsAt);
        }
        if (!hideAfterZeroRef.current) {
          hideAfterZeroRef.current = true;
          clearHideRestTimeout();
          hideRestTimeoutRef.current = window.setTimeout(() => {
            hideRestTimeoutRef.current = null;
            const current = restSessionRef.current;
            if (current && Date.now() >= current.endsAt) {
              setRestSession(null);
            }
            hideAfterZeroRef.current = false;
          }, 600);
        }
      }
    };

    tick();
    const id = window.setInterval(tick, 500);

    const onResume = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("pageshow", onResume);

    return () => {
      window.clearInterval(id);
      clearHideRestTimeout();
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("pageshow", onResume);
    };
  }, [restSession, clearHideRestTimeout]);

  useEffect(() => {
    const restoreRestIfNeeded = () => {
      if (document.visibilityState !== "visible") return;
      const saved = loadRestTimerState(routine.id, todayStr);
      if (!saved) return;
      const current = restSessionRef.current;
      if (current?.endsAt === saved.endsAt) return;
      hideAfterZeroRef.current = false;
      clearHideRestTimeout();
      setRestSession(saved);
      scheduleRestEndInServiceWorker(saved.endsAt);
      setRestTick((n) => n + 1);
    };
    document.addEventListener("visibilitychange", restoreRestIfNeeded);
    window.addEventListener("pageshow", restoreRestIfNeeded);
    return () => {
      document.removeEventListener("visibilitychange", restoreRestIfNeeded);
      window.removeEventListener("pageshow", restoreRestIfNeeded);
    };
  }, [routine.id, todayStr, clearHideRestTimeout]);

  const draftRef = useRef({ inputs, setChecks, completionId });
  useEffect(() => {
    draftRef.current = { inputs, setChecks, completionId };
  }, [inputs, setChecks, completionId]);

  const flushDraft = useCallback(() => {
    if (!submittedRef.current) saveWorkoutDraft(routine.id, todayStr, draftRef.current);
  }, [routine.id, todayStr]);

  useEffect(() => {
    const timer = window.setTimeout(flushDraft, 400);
    return () => window.clearTimeout(timer);
  }, [inputs, setChecks, completionId, flushDraft]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "hidden") flushDraft();
    };
    window.addEventListener("pagehide", flushDraft);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pagehide", flushDraft);
      document.removeEventListener("visibilitychange", onVis);
      flushDraft();
    };
  }, [flushDraft]);

  const startRestTimer = useCallback(() => {
    clearHideRestTimeout();
    hideAfterZeroRef.current = false;
    restChimePlayedRef.current = false;
    restEndNotifiedRef.current = false;
    requestRestNotificationPermissionIfDefault();
    const prev = restChimeAudioRef.current;
    if (prev) {
      prev.pause();
      prev.currentTime = 0;
    }
    const sec = loadRestSeconds();
    const endsAt = Date.now() + sec * 1000;
    scheduleRestEndInServiceWorker(endsAt);
    const session = { endsAt, totalSec: sec };
    saveRestTimerState(routine.id, todayStr, session);
    setRestSession(session);
    setRestTick((n) => n + 1);
  }, [clearHideRestTimeout, routine.id, todayStr]);

  const skipRestTimer = useCallback(() => {
    clearHideRestTimeout();
    const a = restChimeAudioRef.current;
    if (a) {
      a.pause();
      a.currentTime = 0;
    }
    restChimePlayedRef.current = false;
    restEndNotifiedRef.current = false;
    cancelRestEndInServiceWorker();
    clearRestTimerState(routine.id, todayStr);
    setRestSession(null);
    hideAfterZeroRef.current = false;
  }, [clearHideRestTimeout, routine.id, todayStr]);

  const updateSet = useCallback(
    (exerciseId: string, setIndex: number, patch: Partial<SetInput>) => {
      setInputs((prev) => {
        const row = prev[exerciseId];
        if (!row) return prev;
        const copy = row.map((s, i) =>
          i === setIndex ? { ...s, ...patch } : s
        );
        return { ...prev, [exerciseId]: copy };
      });
    },
    []
  );

  const toggleSetDone = useCallback(
    (exerciseId: string, setIndex: number, checked: boolean) => {
      const tapStarted = performance.now();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        performance.clearMeasures("nextset:set-tap");
        performance.measure("nextset:set-tap", { start: tapStarted });
      }));
      setSetChecks((prev) => {
        const row = [...(prev[exerciseId] ?? [])];
        row[setIndex] = checked;
        return { ...prev, [exerciseId]: row };
      });
      if (checked) startRestTimer();
    },
    [startRestTimer]
  );

  const onComplete = async () => {
    if (savingRef.current || submittedRef.current) return;
    const result = collectCompletedExercises(routine, inputs, setChecks);
    if ("error" in result) {
      setSaveError(result.error);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setSaveError(null);
    const started = performance.now();
    try {
      const id = draftRef.current.completionId ?? crypto.randomUUID();
      const pending = { inputs, setChecks, completionId: id };
      draftRef.current = pending;
      saveWorkoutDraft(routine.id, todayStr, pending);
      setCompletionId(id);
      const { summary } = await completeWorkout({
        completionId: id,
        routineId: routine.id,
        date: todayStr,
        exercises: result.exercises,
      });
      submittedRef.current = true;
      skipRestTimer();
      clearWorkoutDraft(routine.id, todayStr);
      onCompleted(summary);
    } catch (error) {
      console.error(error);
      setSaveError("저장 결과를 확인하지 못했어요. 입력은 그대로 두었으니 다시 시도해 주세요.");
    } finally {
      performance.clearMeasures("nextset:workout-save");
      performance.measure("nextset:workout-save", { start: started });
      savingRef.current = false;
      setSaving(false);
    }
  };

  const plannedSets = routine.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);
  const completedSets = Object.values(setChecks).reduce((sum, checks) => sum + checks.filter(Boolean).length, 0);

  return (
    <>
      <div className="workout-progress-strip">
        <div className="workout-progress-copy"><span className="training-icon"><Icon name="target" size={22} /></span><div><p className="eyebrow">STEP BY STEP</p><strong>한 세트씩, 나아가는 중</strong></div></div>
        <div className="workout-progress-value"><strong>{completedSets}<span> / {plannedSets}</span></strong><span>완료한 세트</span></div>
        <div className="workout-progress-track" role="progressbar" aria-label="세트 완료 진행률" aria-valuenow={completedSets} aria-valuemin={0} aria-valuemax={plannedSets || 1}><span style={{ width: `${plannedSets ? completedSets / plannedSets * 100 : 0}%` }} /></div>
      </div>
      <div className="workout-toolbar flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={() => {
            setRestSaved(null);
            setRestEditorSeconds(loadRestSeconds());
          }}
          className="btn-secondary"
        >
          <Icon name="clock" size={16} /> 쉬는 시간 변경하기
        </button>
        {restSaved !== null && (
          <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
            다음 세트부터 {restSaved}초로 쉴 수 있어요.
          </p>
        )}
      </div>
      {restEditorSeconds !== null && (
        <RestDurationDialog
          initialSeconds={restEditorSeconds}
          onDismiss={() => setRestEditorSeconds(null)}
          onSaved={setRestSaved}
        />
      )}
      {lastWeekSession && (
        <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900/50 dark:text-zinc-400">
          지난주({formatShortDate(lastWeekSession.date)}) 기록을 세트마다
          참고할 수 있어요.
        </p>
      )}

      {restSecondsLeft !== null && (
        <div
          className="rest-timer-float fixed bottom-20 left-0 right-0 z-[45] mx-auto max-w-lg px-4 pb-2"
          role="status"
          aria-live="polite"
          aria-label="쉬는 시간 타이머"
        >
          <div className="rounded-2xl border border-emerald-600/40 bg-zinc-900 p-4 text-white shadow-xl dark:bg-zinc-950">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-emerald-200">쉬는 중</p>
              <button
                type="button"
                onClick={skipRestTimer}
                className="rounded-lg border border-zinc-600 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
              >
                건너뛰기
              </button>
            </div>
            <p className="mt-1 font-mono text-3xl font-semibold tabular-nums">
              {formatRestClock(restSecondsLeft)}
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-700">
              <div
                className="h-full rounded-full bg-emerald-500 transition-[width] duration-1000 ease-linear"
                style={{
                  width: `${Math.min(100, Math.max(0, (restSecondsLeft / restTotal) * 100))}%`,
                }}
              />
            </div>
            <p className="mt-3 text-center">
              <Link
                href="/settings?from=workout#rest-timer"
                onClick={flushDraft}
                className="text-xs font-medium text-emerald-300 underline hover:text-emerald-200"
              >
                설정에서 쉬는 시간 바꾸기
              </Link>
            </p>
          </div>
        </div>
      )}

      {sortExercises(routine.exercises).map((ex, exerciseIndex) => {
        const rows = inputs[ex.id] ?? [];
        const checks = setChecks[ex.id] ?? [];
        const lastWeekSets = lastWeekSetsByExercise[ex.id];
        return (
          <Card key={ex.id} className="workout-exercise-card">
            <div className="workout-exercise-heading"><span className="exercise-sequence">{String(exerciseIndex + 1).padStart(2, "0")}</span><div><p className="eyebrow">EXERCISE {String(exerciseIndex + 1).padStart(2, "0")}</p><h2>{ex.name}</h2></div><span className="exercise-done-count">{checks.filter(Boolean).length} / {ex.sets} 세트</span></div>
            <dl className="exercise-target-grid mt-2 grid grid-cols-2 gap-2 text-sm text-zinc-600 dark:text-zinc-400">
              <div>
                <dt className="text-xs uppercase text-zinc-500">목표 무게</dt>
                <dd className="font-medium text-zinc-900 dark:text-zinc-100">
                  {ex.targetWeight} kg
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-zinc-500">목표 횟수</dt>
                <dd className="font-medium text-zinc-900 dark:text-zinc-100">
                  {ex.targetReps}회
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-zinc-500">세트</dt>
                <dd className="font-medium text-zinc-900 dark:text-zinc-100">
                  {ex.sets}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase text-zinc-500">증량</dt>
                <dd className="font-medium text-zinc-900 dark:text-zinc-100">
                  +{ex.incrementWeight} kg
                </dd>
              </div>
            </dl>

            <div className="mt-4 space-y-3">
              {rows.map((row, idx) => {
                const lastWeek = lastWeekSets?.[idx];
                return (
                <div
                  key={idx}
                  className={`workout-set-row ${checks[idx] ? "is-complete" : ""}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <p className="text-xs font-semibold text-zinc-500">
                      {idx + 1}세트
                    </p>
                    {lastWeek && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        지난주 {formatLastWeekSetLine(lastWeek)}
                      </p>
                    )}
                  </div>
                  <div className="workout-set-inputs mt-2 grid gap-2">
                    <div>
                      <label
                        className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
                        htmlFor={`w-${ex.id}-${idx}`}
                      >
                        실제 무게 (kg)
                      </label>
                      <input
                        id={`w-${ex.id}-${idx}`}
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="any"
                        disabled={saving || Boolean(completionId)}
                        className="mt-1 w-full min-h-[48px] rounded-lg border border-zinc-200 bg-white px-3 text-lg outline-none ring-emerald-500 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900"
                        value={row.actualWeight}
                        onChange={(e) =>
                          updateSet(ex.id, idx, {
                            actualWeight: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div>
                      <label
                        className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
                        htmlFor={`r-${ex.id}-${idx}`}
                      >
                        실제 횟수
                      </label>
                      <input
                        id={`r-${ex.id}-${idx}`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        disabled={saving || Boolean(completionId)}
                        className="mt-1 w-full min-h-[48px] rounded-lg border border-zinc-200 bg-white px-3 text-lg outline-none ring-emerald-500 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900"
                        value={row.actualReps}
                        onChange={(e) =>
                          updateSet(ex.id, idx, {
                            actualReps: e.target.value,
                          })
                        }
                      />
                    </div>
                    <label
                      htmlFor={`done-${ex.id}-${idx}`}
                      className="workout-done-control"
                    >
                      <input
                        id={`done-${ex.id}-${idx}`}
                        type="checkbox"
                        checked={checks[idx] ?? false}
                        disabled={saving || Boolean(completionId)}
                        onChange={(e) =>
                          toggleSetDone(ex.id, idx, e.target.checked)
                        }
                        className="h-6 w-6 shrink-0 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        완료
                      </span>
                    </label>
                  </div>
                </div>
              );
              })}
            </div>
          </Card>
        );
      })}

      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        완료로 체크한 세트만 저장돼요. 계획한 세트를 모두 달성해야 목표 무게가 올라가요.
      </p>
      {saveError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{saveError}</p>}
      <button
        type="button"
        onClick={() => void onComplete()}
        disabled={saving || !workoutScrollEnabled}
        aria-busy={saving}
        className="btn-primary workout-finish scroll-mb-64"
      >
        {saving ? "저장 중…" : completionId ? "저장 다시 시도" : "운동 완료"}
      </button>
      {restSecondsLeft !== null && <div className="h-48" aria-hidden="true" />}
    </>
  );
}

function WorkoutTodayContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { ready, routines, weeklySchedule } = useNextSet();

  const today = useMemo(() => new Date(), []);
  const todayStr = formatLocalDate(today);
  const dayKey = getScheduleDayKey(today);
  const routineId = weeklySchedule[dayKey] ?? null;
  const routine = routineId
    ? routines.find((r) => r.id === routineId)
    : null;

  const [completionRevision, setCompletionRevision] = useState(0);
  const [summary, setSummary] = useState<WorkoutCompletionSummaryItem[] | null>(
    null
  );

  useEffect(() => {
    if (!routine || searchParams.get("start") !== "1") return;
    clearWorkoutScrollAnchor(routine.id, todayStr);
    router.replace("/workout/today");
  }, [routine, todayStr, searchParams, router]);

  if (!ready) {
    return (
      <LoadingIndicator />
    );
  }

  if (!routine) {
    return (
      <div className="page-stack workout-page">
        <PageHeader eyebrow="TODAY’S TRAINING" title="오늘의 운동" description="잘 쉬는 것도, 잘하는 운동의 일부예요." />
        <Card className="workout-rest-day">
          <span className="training-icon"><Icon name="leaf" size={32} /></span>
          <h2>오늘은 잠시, 숨 고르기.</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            오늘은 휴식이거나 배정된 루틴이 없어요. 스케줄에서 루틴을 배정한 뒤
            다시 열어 주세요.
          </p>
          <Link
            href="/schedule"
            className="btn-primary mt-4"
          >
            주간 스케줄 보기
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="page-stack workout-page">
      <PageHeader eyebrow="TODAY’S TRAINING" title={routine.name} description={`${today.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" })} · 운동 ${routine.exercises.length}개 · 나만의 페이스로 채워가세요.`} action={<Link href="/" className="btn-secondary"><Icon name="chevron-left" size={16} /> 홈으로</Link>} />

      <WorkoutRoutineInputs
        key={`${routine.id}-${routine.updatedAt}-${completionRevision}`}
        routine={routine}
        todayStr={todayStr}
        onCompleted={(value) => {
          setSummary(value);
          setCompletionRevision((revision) => revision + 1);
        }}
      />

      {summary && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="summary-title"
        >
          <div className="workout-summary max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-zinc-900">
            <span className="training-icon"><Icon name="check" size={32} /></span>
            <p className="eyebrow">ONE STEP STRONGER</p>
            <h2
              id="summary-title"
              className="text-lg font-semibold text-zinc-900 dark:text-zinc-50"
            >
              운동을 완료했어요
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              다음에 이 루틴을 할 때 적용될 목표 무게예요.
            </p>
            <ul className="mt-4 space-y-3">
              {summary.map((item) => (
                <li
                  key={item.name}
                  className={`rounded-xl border p-3 text-sm ${
                    item.increased
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100"
                      : "border-zinc-200 bg-zinc-50 text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                  }`}
                >
                  <p className="font-semibold">{item.name}</p>
                  <p className="mt-1">
                    {item.previousTarget} kg → {item.nextTarget} kg
                    {!item.increased && " (유지)"}
                  </p>
                  <p className="mt-1 text-xs opacity-90">{item.reason}</p>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="mt-6 w-full min-h-[52px] rounded-xl bg-zinc-900 text-base font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900"
              onClick={() => {
                setSummary(null);
                router.push("/");
              }}
            >
              확인
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function WorkoutTodayPage() {
  return (
    <Suspense
      fallback={
        <LoadingIndicator />
      }
    >
      <WorkoutTodayContent />
    </Suspense>
  );
}
