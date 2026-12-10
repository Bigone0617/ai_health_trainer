"use client";

import Link from "next/link";
import { LoadingIndicator } from "@/components/LoadingIndicator";
import { PageHeader } from "@/components/PageHeader";
import { Icon } from "@/components/Icon";
import { useNextSet } from "@/providers/nextset-provider";

export default function RoutinesListPage() {
  const { ready, routines, deleteRoutine, duplicateRoutine } = useNextSet();
  if (!ready) return <LoadingIndicator />;

  return (
    <div className="page-stack">
      <PageHeader eyebrow="YOUR TRAINING LIBRARY" title="나만의 루틴" description="목표에 맞는 운동을 모아, 꾸준함을 만드는 계획." action={<Link href="/routines/new" className="btn-primary"><Icon name="plus" size={18} /> 새 루틴 만들기</Link>} />
      <div className="collection-heading"><p>전체 루틴 <span>{routines.length}</span></p><span className="muted">내 페이스에 맞게 구성해 보세요</span></div>
      {routines.length === 0 ? (
        <div className="management-empty"><span className="management-empty-icon"><Icon name="dumbbell" size={32} /></span><h2>첫 루틴부터 시작해 볼까요?</h2><p>즐겨 하는 운동을 추가하고 나에게 맞는 세트와 무게를 정해 보세요.</p><Link className="btn-primary" href="/routines/new">루틴 만들기 <Icon name="arrow-right" size={18} /></Link></div>
      ) : (
        <ul className="routine-collection">
          {routines.map((routine, index) => {
            const exercises = [...routine.exercises].sort((a, b) => a.order - b.order);
            return (
              <li key={routine.id} className="routine-tile">
                <div className={`routine-tile-top routine-tone-${index % 3}`}><span className="eyebrow">ROUTINE {String(index + 1).padStart(2, "0")}</span><Icon name="dumbbell" size={24} /></div>
                <div className="routine-tile-content">
                  <Link href={`/routines/${routine.id}`} className="routine-title-link"><h2>{routine.name}</h2><Icon name="arrow-up-right" size={20} /></Link>
                  <p className="routine-meta">운동 {exercises.length}개 <span>·</span> 총 {exercises.reduce((total, ex) => total + ex.sets, 0)}세트</p>
                  <ul className="routine-exercise-preview">{exercises.slice(0, 3).map((exercise) => <li key={exercise.id}><span>{exercise.name}</span><span>{exercise.sets} × {exercise.targetReps}</span></li>)}{exercises.length === 0 && <li className="muted">운동을 추가해 루틴을 완성하세요.</li>}</ul>
                  {exercises.length > 3 && <p className="routine-more">+ {exercises.length - 3}개 운동 더 보기</p>}
                </div>
                <div className="routine-tile-actions">
                  <Link href={`/routines/${routine.id}`} className="routine-edit">루틴 편집 <Icon name="chevron-right" size={16} /></Link>
                  <button type="button" onClick={() => void duplicateRoutine(routine.id)} aria-label={`${routine.name} 복제`}>복제</button>
                  <button type="button" className="quiet-danger" aria-label={`${routine.name} 삭제`} onClick={() => { if (confirm(`「${routine.name}」 루틴을 삭제할까요? 되돌릴 수 없어요. 스케줄에 배정돼 있으면 해당 요일은 비워져요.`)) void deleteRoutine(routine.id); }}>삭제</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
