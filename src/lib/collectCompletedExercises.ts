import type { Routine, WorkoutSetLog } from "./types";
import type { WorkoutDraftSetInput } from "./workoutDraftStorage";

type CompletedExercise = {
  routineExerciseId: string;
  name: string;
  targetSets: number;
  targetReps: number;
  targetWeight: number;
  incrementWeight: number;
  sets: WorkoutSetLog[];
};

export function collectCompletedExercises(
  routine: Routine,
  inputs: Record<string, WorkoutDraftSetInput[]>,
  checks: Record<string, boolean[]>,
): { exercises: CompletedExercise[] } | { error: string } {
  const exercises: CompletedExercise[] = [];
  for (const ex of [...routine.exercises].sort((a, b) => a.order - b.order)) {
    const sets: WorkoutSetLog[] = [];
    for (let i = 0; i < ex.sets; i++) {
      if (checks[ex.id]?.[i] !== true) continue;
      const input = inputs[ex.id]?.[i];
      const weightText = input?.actualWeight.trim().replace(",", ".") ?? "";
      const repsText = input?.actualReps.trim() ?? "";
      const actualWeight = Number(weightText);
      const actualReps = Number(repsText);
      if (
        !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(weightText) ||
        !/^\d+$/.test(repsText) ||
        !Number.isFinite(actualWeight) ||
        !Number.isSafeInteger(actualReps)
      ) {
        return { error: `${ex.name} ${i + 1}세트의 무게와 횟수를 확인해 주세요. 횟수는 정수로 입력해 주세요.` };
      }
      sets.push({
        setNumber: i + 1,
        targetWeight: ex.targetWeight,
        targetReps: ex.targetReps,
        actualWeight,
        actualReps,
      });
    }
    if (!sets.length) continue;
    exercises.push({
      routineExerciseId: ex.id,
      name: ex.name,
      targetSets: ex.sets,
      targetReps: ex.targetReps,
      targetWeight: ex.targetWeight,
      incrementWeight: ex.incrementWeight,
      sets,
    });
  }
  return exercises.length ? { exercises } : { error: "완료한 세트를 한 개 이상 체크해 주세요." };
}
