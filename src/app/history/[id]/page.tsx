"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo } from "react";
import { LoadingIndicator } from "@/components/LoadingIndicator";
import { Card } from "@/components/Card";
import { PageHeader } from "@/components/PageHeader";
import { Icon } from "@/components/Icon";
import { formatDisplayDate } from "@/lib/dateUtils";
import { workoutSessionVolume } from "@/lib/workoutStats";
import { useNextSet } from "@/providers/nextset-provider";

export default function HistoryDetailPage() {
  const params = useParams();
  const id = String(params.id ?? "");
  const { historyReady, workoutSessions } = useNextSet();
  const session = useMemo(() => workoutSessions.find((s) => s.id === id), [workoutSessions, id]);
  if (!historyReady) return <LoadingIndicator />;
  if (!session) return <div className="management-empty"><Icon name="chart" size={32} /><h1>기록을 찾을 수 없어요</h1><Link href="/history" className="btn-secondary">기록 목록으로</Link></div>;
  const volume = workoutSessionVolume(session);
  return (
    <div className="page-stack">
      <Link href="/history" className="back-to-history"><Icon name="chevron-left" size={18} /> 전체 운동 기록</Link>
      <PageHeader eyebrow="SESSION RECAP" title={session.routineName} description={formatDisplayDate(session.date)} />
      <div className="session-summary"><div><Icon name="check" size={20} /><span>완료한 운동</span><strong>{session.exercises.length}<small>개</small></strong></div><div><Icon name="dumbbell" size={20} /><span>완료한 세트</span><strong>{session.exercises.reduce((count, exercise) => count + exercise.sets.length, 0)}<small>세트</small></strong></div><div><Icon name="chart" size={20} /><span>총 운동 볼륨</span><strong>{Math.round(volume).toLocaleString("ko-KR")}<small>kg·회</small></strong></div></div>
      <div className="session-exercise-grid">{session.exercises.map((exercise, index) => <Card key={exercise.routineExerciseId} className="session-exercise"><div className="session-exercise-heading"><span className="session-exercise-number">{String(index + 1).padStart(2, "0")}</span><h2>{exercise.name}</h2><span className={`exercise-result ${exercise.successful ? "exercise-result-up" : ""}`}>{exercise.successful ? "증량" : "유지"}</span></div><p className="session-target">당시 목표 {exercise.targetWeight} kg × {exercise.targetReps}회</p><ul className="session-set-list">{exercise.sets.map((set) => <li key={set.setNumber}><span>{set.setNumber}세트</span><strong>{set.actualWeight}<small> kg</small><span> × </span>{set.actualReps}<small> 회</small></strong><Icon name="check" size={16} /></li>)}</ul><div className="session-next-target"><span>다음 목표 무게</span><strong>{exercise.nextTargetWeight} kg</strong><Icon name={exercise.successful ? "arrow-up-right" : "arrow-right"} size={16} /></div></Card>)}</div>
    </div>
  );
}
