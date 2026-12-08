import type { Routine, WorkoutExerciseLog, WorkoutSession } from "./types";

type ProgressiveOverloadInput = Pick<
  WorkoutExerciseLog,
  "targetSets" | "targetReps" | "targetWeight" | "incrementWeight" | "sets"
>;

export function computeProgressiveOverload(
  exercise: ProgressiveOverloadInput
): { successful: boolean; nextTargetWeight: number; reason: string } {
  const { targetSets, targetReps, targetWeight, incrementWeight, sets } = exercise;
  const complete = targetSets > 0 &&
    sets.length === targetSets &&
    new Set(sets.map((set) => set.setNumber)).size === targetSets;
  const successful = complete && incrementWeight > 0 &&
    sets.every((set) => set.actualReps >= targetReps && set.actualWeight >= targetWeight);
  return {
    successful,
    nextTargetWeight: successful ? targetWeight + incrementWeight : targetWeight,
    reason: !complete ? "완료한 세트만 기록했어요. 목표 무게는 유지돼요."
      : successful ? "모든 세트가 목표 무게와 횟수를 달성했어요."
      : incrementWeight <= 0 ? "증량이 설정되어 있지 않아 목표 무게를 유지했어요."
      : "일부 세트가 목표 무게 또는 횟수에 미달해 목표 무게를 유지했어요.",
  };
}

/** Recheck against the current routine so an old device cannot overwrite a new target. */
export function reconcileCompletedWorkout(session: WorkoutSession, routine: Routine) {
  const exercises = session.exercises.map((log) => {
    const current = routine.exercises.find((exercise) => exercise.id === log.routineExerciseId);
    if (!current || current.targetWeight !== log.targetWeight ||
      current.targetReps !== log.targetReps || current.sets !== log.targetSets ||
      current.incrementWeight !== log.incrementWeight) {
      return { ...log, successful: false, nextTargetWeight: current?.targetWeight ?? log.targetWeight };
    }
    const { successful, nextTargetWeight } = computeProgressiveOverload(log);
    return { ...log, successful, nextTargetWeight };
  });
  const updated = exercises.some((log) => log.successful) ? {
    ...routine,
    updatedAt: session.completedAt,
    exercises: routine.exercises.map((exercise) => {
      const log = exercises.find((entry) => entry.routineExerciseId === exercise.id && entry.successful);
      return log ? { ...exercise, targetWeight: log.nextTargetWeight } : exercise;
    }),
  } : routine;
  return { session: { ...session, exercises }, routine: updated };
}
