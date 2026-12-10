"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { LoadingIndicator } from "@/components/LoadingIndicator";
import { Card } from "@/components/Card";
import { PageHeader } from "@/components/PageHeader";
import { Icon } from "@/components/Icon";
import { WorkoutHistoryCalendar } from "@/components/WorkoutHistoryCalendar";
import { formatShortDate } from "@/lib/dateUtils";
import { workoutSessionVolume } from "@/lib/workoutStats";
import { useNextSet } from "@/providers/nextset-provider";

type ViewMode = "list" | "calendar";

export default function HistoryPage() {
  const { historyReady, workoutSessions } = useNextSet();
  const [view, setView] = useState<ViewMode>("list");
  const sorted = useMemo(() => [...workoutSessions].sort((a, b) => (b.date + b.completedAt).localeCompare(a.date + a.completedAt)), [workoutSessions]);
  if (!historyReady) return <LoadingIndicator />;
  const totalVolume = sorted.reduce((total, session) => total + workoutSessionVolume(session), 0);
  return (
    <div className="page-stack">
      <PageHeader eyebrow="EVERY SESSION COUNTS" title="쌓여 가는 기록" description="어제보다 한 걸음 더. 나의 꾸준함을 돌아보세요." action={<Link href="/workout/today" className="btn-primary">오늘 운동하기 <Icon name="arrow-right" size={18} /></Link>} />
      {sorted.length === 0 ? <div className="management-empty history-empty"><div className="empty-calendar-art" aria-hidden="true"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><i /><i /><i className="empty-calendar-today"><Icon name="plus" size={18} /></i><i /><i /></div><h2>오늘이 첫 번째 기록이 되는 날</h2><p>운동을 완료하면 세트, 무게, 볼륨을 한눈에 돌아볼 수 있어요.<br />작은 시작도 소중한 기록이 됩니다.</p><Link className="btn-primary" href="/workout/today">첫 운동 시작하기 <Icon name="arrow-right" size={18} /></Link><Link href="/schedule" className="empty-secondary-link">먼저 스케줄 살펴보기</Link></div> : <>
        <div className="history-summary"><div><span className="eyebrow">MY TRAINING JOURNEY</span><p><strong>{sorted.length}</strong>번의 운동을 쌓았어요.</p></div><div className="history-summary-volume"><span>누적 운동 볼륨</span><strong>{Math.round(totalVolume).toLocaleString("ko-KR")}<small> kg·회</small></strong></div></div>
        <div className="collection-heading"><p>운동 히스토리</p><div className="history-view-switch" role="group" aria-label="보기 방식"><button type="button" aria-pressed={view === "list"} onClick={() => setView("list")} className={view === "list" ? "is-active" : ""}><Icon name="menu" size={16} /> 목록</button><button type="button" aria-pressed={view === "calendar"} onClick={() => setView("calendar")} className={view === "calendar" ? "is-active" : ""}><Icon name="calendar" size={16} /> 달력</button></div></div>
        {view === "calendar" ? <WorkoutHistoryCalendar sessions={workoutSessions} /> : <ul className="history-list">{sorted.map((session) => <li key={session.id}><Link href={`/history/${session.id}`} className="history-record-link"><Card className="history-record"><span className="history-record-date"><strong>{session.date.slice(8)}</strong><small>{session.date.slice(0, 7)}</small></span><div className="history-record-main"><p className="eyebrow">WORKOUT COMPLETE</p><h2>{session.routineName}</h2><p>운동 {session.exercises.length}개 <span>·</span> {session.exercises.reduce((total, exercise) => total + exercise.sets.length, 0)}세트 완료</p></div><div className="history-record-volume"><span>총 볼륨</span><strong>{Math.round(workoutSessionVolume(session)).toLocaleString("ko-KR")} <small>kg·회</small></strong></div><Icon name="arrow-up-right" size={20} /><span className="sr-only">{formatShortDate(session.date)} 운동 상세 보기</span></Card></Link></li>)}</ul>}
      </>}
    </div>
  );
}
