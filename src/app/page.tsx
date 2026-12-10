"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Card } from "@/components/Card";
import { Icon } from "@/components/Icon";
import { PageHeader } from "@/components/PageHeader";
import { LoadingIndicator } from "@/components/LoadingIndicator";
import { WeightTrendChart } from "@/components/WeightTrendChart";
import { formatLocalDate, getScheduleDayKey } from "@/lib/dateUtils";
import { buildWeightChartData, sortedByDate } from "@/lib/weightStats";
import { SCHEDULE_DAYS } from "@/lib/scheduleLabels";
import { useNextSet } from "@/providers/nextset-provider";
const SHARE_APP_URL = "https://ai-health-trainer.vercel.app/";
export default function HomePage() {
  const {ready, routines, weeklySchedule, weightLogs, upsertWeightForDate} = useNextSet();
  const today = useMemo(() => new Date(), []);
  const todayStr = formatLocalDate(today);
  const dayKey = getScheduleDayKey(today);
  const todayRoutine = routines.find(r => r.id === weeklySchedule[dayKey]);
  const todayWeight = weightLogs.find(l => l.date === todayStr);
  const latest = sortedByDate(weightLogs).at(-1);
  const chartData = buildWeightChartData(weightLogs, 30);
  const plannedDays = SCHEDULE_DAYS.filter(({key}) => routines.some(r => r.id === weeklySchedule[key])).length;
  const [weightInput, setWeightInput] = useState("");
  const [weightMessage, setWeightMessage] = useState("");
  const [savingWeight, setSavingWeight] = useState(false);
  const [shareHint, setShareHint] = useState<string | null>(null);
  const onShareApp = async () => {
    setShareHint(null);
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: "NextSet — 운동 기록",
          text: "NextSet 운동 기록 앱",
          url: SHARE_APP_URL,
        });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(SHARE_APP_URL);
        setShareHint("링크를 복사했어요.");
        window.setTimeout(() => setShareHint(null), 2500);
        return;
      }
      window.prompt("아래 링크를 복사해 주세요.", SHARE_APP_URL);
    } catch (err: unknown) {
      const aborted =
        err &&
        typeof err === "object" &&
        "name" in err &&
        (err as { name: string }).name === "AbortError";
      if (aborted) return;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(SHARE_APP_URL);
          setShareHint("링크를 복사했어요.");
          window.setTimeout(() => setShareHint(null), 2500);
        }
      } catch {
        setShareHint("공유에 실패했어요. 링크를 직접 복사해 주세요.");
        window.setTimeout(() => setShareHint(null), 3000);
      }
    }
  };

  if (!ready) return <LoadingIndicator />;
  async function onSaveWeight(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(weightInput.replace(",", "."));
    if (!Number.isFinite(value) || value <= 0) { setWeightMessage("0보다 큰 체중을 입력해 주세요."); return; }
    if (savingWeight) return;
    setSavingWeight(true);
    const saved = await upsertWeightForDate(todayStr, value);
    setSavingWeight(false);
    if (saved) { setWeightInput(""); setWeightMessage("오늘의 체중을 기록했어요."); }
  }
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const totalSets = todayRoutine?.exercises.reduce((sum, ex) => sum + ex.sets, 0) ?? 0;
  return <div className="page-stack dashboard">
    <PageHeader eyebrow="YOUR DAILY MOMENTUM" title="오늘도, 한 세트 더." description="나만의 페이스로 쌓아가는 더 나은 내일." action={<div className="dashboard-date"><Icon name="calendar" size={18} /><span>{today.toLocaleDateString("ko-KR", {month:"long", day:"numeric", weekday:"long"})}</span><button type="button" className="icon-button" aria-label="앱 공유하기" onClick={() => void onShareApp()}><Icon name="share" size={17} /></button></div>} />
    {shareHint && <p className="inline-feedback" role="status">{shareHint}</p>}
    <section className="overview-stats" aria-label="나의 트레이닝 요약">
      <Card className="overview-stat"><span className="stat-icon"><Icon name="dumbbell" size={21} /></span><div><p>나의 루틴</p><strong>{routines.length}<small>개</small></strong></div><Link href="/routines" className="stat-link" aria-label="나의 루틴 보기"><Icon name="arrow-up-right" size={18} /></Link></Card>
      <Card className="overview-stat"><span className="stat-icon"><Icon name="calendar" size={21} /></span><div><p>주간 운동 계획</p><strong>{plannedDays}<small>/ 7일</small></strong></div><Link href="/schedule" className="stat-link" aria-label="주간 스케줄 보기"><Icon name="arrow-up-right" size={18} /></Link></Card>
      <Card className="overview-stat"><span className="stat-icon"><Icon name="scale" size={21} /></span><div><p>최근 체중</p><strong>{latest ? latest.weight.toFixed(1) : "—"}<small>kg</small></strong></div><Link href="/weight" className="stat-link" aria-label="체중 기록 보기"><Icon name="arrow-up-right" size={18} /></Link></Card>
    </section>
    <div className="dashboard-main-grid">
      <section className="today-workout" aria-labelledby="today-routine-title">
        <div className="workout-hero">
          <div className="hero-copy"><span className="hero-label"><span /> TODAY’S WORKOUT</span><h2 id="today-routine-title">{todayRoutine ? todayRoutine.name : routines.length ? "오늘은, 잠시 쉬어가요." : "첫 루틴을 시작해 볼까요?"}</h2><p>{todayRoutine ? "준비는 끝났어요. 오늘의 나를 한 단계 더." : "꾸준한 변화는 나에게 맞는 계획에서 시작돼요."}</p><div className="hero-pills">{todayRoutine ? <><span><Icon name="dumbbell" size={14} />운동 {todayRoutine.exercises.length}개</span><span><Icon name="target" size={14} />총 {totalSets}세트</span></> : <span><Icon name="leaf" size={14} />회복도 훈련의 일부예요</span>}</div></div>
          <div className="hero-art" aria-hidden="true"><div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" /><div className="hero-orbit orbit-three" /><Icon name="dumbbell" size={92} /><span>MAKE<br />YOUR<br /><b>NEXT SET.</b></span></div>
          <Link href={todayRoutine ? "/workout/today?start=1" : routines.length ? "/schedule" : "/routines/new"} className="hero-start">{todayRoutine ? "오늘 운동 시작하기" : routines.length ? "운동 스케줄 정하기" : "첫 루틴 만들기"}<Icon name="arrow-right" size={20} /></Link>
        </div>
        <div className="routine-preview"><div className="section-heading"><h3>오늘의 운동 미리보기</h3>{todayRoutine && <Link href={`/routines/${todayRoutine.id}`}>루틴 편집<Icon name="arrow-up-right" size={14} /></Link>}</div>{todayRoutine ? <div className="exercise-preview-list">{[...todayRoutine.exercises].sort((a,b) => a.order-b.order).slice(0,3).map((exercise, index) => <div className="exercise-preview" key={exercise.id}><span className="exercise-number">{String(index+1).padStart(2,"0")}</span><strong>{exercise.name}</strong><span>{exercise.sets} × {exercise.targetReps}<small>{exercise.targetWeight} kg</small></span></div>)}{todayRoutine.exercises.length > 3 && <Link className="more-exercises" href="/workout/today">외 {todayRoutine.exercises.length-3}개 운동 모두 보기<Icon name="chevron-right" size={14} /></Link>}</div> : <p className="empty-preview">{routines.length ? "스케줄에서 오늘 할 루틴을 선택할 수 있어요." : "루틴을 추가하면 운동 목록을 볼 수 있어요."}</p>}</div>
      </section>
      <Card className="weight-overview"><div className="section-heading"><div><p className="eyebrow">BODY CHECK-IN</p><h2>몸의 변화를 기록해요</h2></div><Link href="/weight" className="icon-button" aria-label="체중 그래프 보기"><Icon name="arrow-up-right" size={18} /></Link></div><div className="weight-reading"><strong>{latest ? latest.weight.toFixed(1) : "—"}</strong><span>kg</span>{latest && <small>{latest.date.slice(5).replace("-", ".")} 기록</small>}</div>
        {chartData.length > 1 ? <div className="home-weight-chart"><WeightTrendChart data={chartData} /></div> : <div className="weight-blank-chart"><div className="weight-guide-line" /><span className="weight-single-point" /><p>기록이 쌓이면<br />변화를 한눈에 볼 수 있어요.</p></div>}
        <form onSubmit={onSaveWeight} className="weight-quick-form"><label htmlFor="today-weight">오늘의 체중 <span>{todayWeight ? "기록 완료" : "아직 기록하지 않았어요"}</span></label><div><input id="today-weight" type="number" step="any" min="0.1" inputMode="decimal" required value={weightInput} onChange={e => {setWeightInput(e.target.value); setWeightMessage("");}} placeholder={todayWeight ? String(todayWeight.weight) : "체중 입력"} aria-describedby="weight-unit" /><span id="weight-unit">kg</span><button type="submit" className="btn-primary" disabled={savingWeight} aria-label="오늘 체중 저장">{savingWeight ? "저장 중" : "기록"}</button></div><p className="weight-feedback" role="status">{weightMessage || "작은 변화도 소중한 기록이 됩니다."}</p></form>
      </Card>
    </div>
    <section className="weekly-overview" aria-labelledby="weekly-heading"><div className="section-heading"><div><p className="eyebrow">KEEP YOUR RHYTHM</p><h2 id="weekly-heading">이번 주의 나의 페이스</h2></div><Link href="/schedule">스케줄 관리<Icon name="arrow-right" size={16} /></Link></div><div className="week-strip">{SCHEDULE_DAYS.map(({key,label}, index) => {const date = new Date(monday); date.setDate(monday.getDate()+index); const routine = routines.find(r=>r.id===weeklySchedule[key]); const isToday = key===dayKey; return <Link href="/schedule" key={key} className={`week-day ${isToday ? "is-today" : ""}`} aria-label={`${label} ${routine?.name ?? "휴식"}${isToday ? ", 오늘" : ""}`}><div><span>{label.slice(0,1)}</span>{isToday && <small>TODAY</small>}</div><strong>{date.getDate()}</strong><span className={`week-day-icon ${routine ? "planned" : "rest"}`}><Icon name={routine ? "dumbbell" : "leaf"} size={17} /></span><p>{routine?.name ?? "휴식과 회복"}</p></Link>;})}</div></section>
    <div className="dashboard-bottom-links"><Link href="/routines"><span className="bottom-link-icon"><Icon name="plus" /></span><div><strong>나에게 맞는 루틴</strong><p>운동과 목표를 직접 구성해 보세요.</p></div><Icon name="arrow-up-right" size={20} /></Link><Link href="/history"><span className="bottom-link-icon"><Icon name="chart" /></span><div><strong>꾸준함을 돌아보는 시간</strong><p>지금까지 쌓아온 운동 기록을 확인해요.</p></div><Icon name="arrow-up-right" size={20} /></Link></div>
  </div>;
}
