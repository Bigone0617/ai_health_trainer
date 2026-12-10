"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Icon } from "@/components/Icon";
import type { Routine, RoutineExercise } from "@/lib/types";
import { useNextSet } from "@/providers/nextset-provider";

function nowIso() {
  return new Date().toISOString();
}

function newId() {
  return crypto.randomUUID();
}

type DraftExercise = {
  clientKey: string;
  id: string;
  name: string;
  sets: string;
  targetReps: string;
  targetWeight: string;
  incrementWeight: string;
  order: number;
};

function exerciseToDraft(ex: RoutineExercise, order: number): DraftExercise {
  return {
    clientKey: ex.id,
    id: ex.id,
    name: ex.name,
    sets: String(ex.sets),
    targetReps: String(ex.targetReps),
    targetWeight: String(ex.targetWeight),
    incrementWeight: String(ex.incrementWeight),
    order,
  };
}

function parseDraft(
  d: DraftExercise
): Omit<RoutineExercise, "order"> | null {
  const sets = Number(d.sets);
  const targetReps = Number(d.targetReps);
  const targetWeight = Number(d.targetWeight.replace(",", "."));
  const incrementWeight = Number(d.incrementWeight.replace(",", "."));
  if (!d.name.trim()) return null;
  if (
    !Number.isFinite(sets) ||
    !Number.isFinite(targetReps) ||
    !Number.isFinite(targetWeight) ||
    !Number.isFinite(incrementWeight) ||
    sets <= 0 ||
    targetReps <= 0 ||
    targetWeight < 0 ||
    incrementWeight < 0
  ) {
    return null;
  }
  return {
    id: d.id,
    name: d.name.trim(),
    sets: Math.floor(sets),
    targetReps: Math.floor(targetReps),
    targetWeight,
    incrementWeight,
  };
}

export function RoutineEditor({
  initialRoutine,
}: {
  initialRoutine: Routine | null;
}) {
  const router = useRouter();
  const { upsertRoutine } = useNextSet();
  const isNew = !initialRoutine;
  const [generatedRoutineId] = useState(() => crypto.randomUUID());
  const routineId = initialRoutine?.id ?? generatedRoutineId;
  const [name, setName] = useState(initialRoutine?.name ?? "새 루틴");
  const [exercises, setExercises] = useState<DraftExercise[]>(() => {
    if (initialRoutine && initialRoutine.exercises.length > 0) {
      return [...initialRoutine.exercises]
        .sort((a, b) => a.order - b.order)
        .map((ex, i) => exerciseToDraft(ex, i));
    }
    return [
      {
        clientKey: newId(),
        id: newId(),
        name: "",
        sets: "3",
        targetReps: "8",
        targetWeight: "0",
        incrementWeight: "2.5",
        order: 0,
      },
    ];
  });

  const addExercise = () => {
    setExercises((prev) => {
      const nextOrder = prev.length;
      return [
        ...prev,
        {
          clientKey: newId(),
          id: newId(),
          name: "",
          sets: "3",
          targetReps: "8",
          targetWeight: "0",
          incrementWeight: "2.5",
          order: nextOrder,
        },
      ];
    });
  };

  const removeExercise = (clientKey: string) => {
    setExercises((prev) =>
      prev
        .filter((e) => e.clientKey !== clientKey)
        .map((e, i) => ({ ...e, order: i }))
    );
  };

  const move = (clientKey: string, dir: -1 | 1) => {
    setExercises((prev) => {
      const idx = prev.findIndex((e) => e.clientKey === clientKey);
      const j = idx + dir;
      if (idx < 0 || j < 0 || j >= prev.length) return prev;
      const copy = [...prev];
      const tmp = copy[idx];
      copy[idx] = copy[j]!;
      copy[j] = tmp!;
      return copy.map((e, i) => ({ ...e, order: i }));
    });
  };

  const patchExercise = (
    clientKey: string,
    patch: Partial<DraftExercise>
  ) => {
    setExercises((prev) =>
      prev.map((e) => (e.clientKey === clientKey ? { ...e, ...patch } : e))
    );
  };

  const [saving, setSaving] = useState(false);
  const onSave = async () => {
    if (saving) return;
    const parsed: RoutineExercise[] = [];
    for (const row of exercises) {
      const p = parseDraft(row);
      if (!p) {
        alert(
          "운동마다 이름을 입력하고, 세트·횟수·무게는 올바른 양수인지 확인해 주세요."
        );
        return;
      }
      parsed.push({ ...p, order: parsed.length });
    }

    const t = nowIso();
    const routine: Routine = {
      id: routineId,
      name: name.trim() || "이름 없는 루틴",
      exercises: parsed,
      createdAt: initialRoutine?.createdAt ?? t,
      updatedAt: t,
    };
    setSaving(true);
    try {
      if (await upsertRoutine(routine)) router.push("/routines");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-stack routine-editor">
      <PageHeader eyebrow="BUILD YOUR ROUTINE" title={isNew ? "새로운 루틴 만들기" : "나의 루틴 다듬기"} description="운동 순서와 목표를 정하고, 조금씩 더 나아가세요." action={<Link href="/routines" className="btn-secondary">취소</Link>} />

      <label className="routine-name-field flex flex-col gap-2 text-sm font-medium text-zinc-700 dark:text-zinc-300">
        루틴 이름
        <input
          className="min-h-[48px] rounded-xl border border-zinc-200 bg-white px-3 text-base outline-none ring-emerald-500 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
          운동 목록
        </h2>
        <button
          type="button"
          onClick={addExercise}
          className="btn-secondary"
        >
          <Icon name="plus" size={17} /> 운동 추가
        </button>
      </div>

      <div className="editor-exercise-grid">
        {exercises.map((ex, idx) => (
          <div
            key={ex.clientKey}
            className="editor-exercise-card"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="editor-exercise-number">
                <span>{String(idx + 1).padStart(2, "0")}</span> 운동
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="editor-reorder-button"
                  onClick={() => move(ex.clientKey, -1)}
                  disabled={idx === 0}
                >
                  위로
                </button>
                <button
                  type="button"
                  className="editor-reorder-button"
                  onClick={() => move(ex.clientKey, 1)}
                  disabled={idx === exercises.length - 1}
                >
                  아래로
                </button>
                <button
                  type="button"
                  className="editor-remove-button"
                  onClick={() => removeExercise(ex.clientKey)}
                >
                  삭제
                </button>
              </div>
            </div>

            <label className="mt-3 flex flex-col gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
              운동 이름
              <input
                className="min-h-[48px] rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-base dark:border-zinc-700 dark:bg-zinc-950"
                value={ex.name}
                onChange={(e) =>
                  patchExercise(ex.clientKey, { name: e.target.value })
                }
              />
            </label>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                세트 수
                <input
                  type="number"
                  inputMode="numeric"
                  className="min-h-[48px] rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-base dark:border-zinc-700 dark:bg-zinc-950"
                  value={ex.sets}
                  onChange={(e) =>
                    patchExercise(ex.clientKey, { sets: e.target.value })
                  }
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                목표 횟수 (회)
                <input
                  type="number"
                  inputMode="numeric"
                  className="min-h-[48px] rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-base dark:border-zinc-700 dark:bg-zinc-950"
                  value={ex.targetReps}
                  onChange={(e) =>
                    patchExercise(ex.clientKey, { targetReps: e.target.value })
                  }
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                목표 무게 (kg)
                <input
                  type="number"
                  inputMode="decimal"
                  className="min-h-[48px] rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-base dark:border-zinc-700 dark:bg-zinc-950"
                  value={ex.targetWeight}
                  onChange={(e) =>
                    patchExercise(ex.clientKey, {
                      targetWeight: e.target.value,
                    })
                  }
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                증량 (kg)
                <input
                  type="number"
                  inputMode="decimal"
                  className="min-h-[48px] rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-base dark:border-zinc-700 dark:bg-zinc-950"
                  value={ex.incrementWeight}
                  onChange={(e) =>
                    patchExercise(ex.clientKey, {
                      incrementWeight: e.target.value,
                    })
                  }
                />
              </label>
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => void onSave()}
        disabled={saving}
        className="btn-primary editor-save"
      >
        <Icon name="check" size={18} /> {saving ? "저장 중…" : "루틴 저장"}
      </button>
    </div>
  );
}
