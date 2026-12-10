"use client";

import { useMemo, useState } from "react";
import { LoadingIndicator } from "@/components/LoadingIndicator";
import { PageHeader } from "@/components/PageHeader";
import { Icon } from "@/components/Icon";
import { Card } from "@/components/Card";
import { WeightTrendChart } from "@/components/WeightTrendChart";
import { formatLocalDate } from "@/lib/dateUtils";
import { averageLast7Days, buildWeightChartData, latestWeight, sortedByDate, startingWeight } from "@/lib/weightStats";
import { useNextSet } from "@/providers/nextset-provider";

export default function WeightPage() {
  const { ready, weightLogs, upsertWeightForDate, deleteWeightLog } = useNextSet();
  const [date, setDate] = useState(() => formatLocalDate(new Date()));
  const [weight, setWeight] = useState("");
  const [saved, setSaved] = useState(false);
  const chartData = useMemo(() => buildWeightChartData(weightLogs, 30), [weightLogs]);
  const sorted = useMemo(() => sortedByDate(weightLogs), [weightLogs]);
  const recent = useMemo(() => [...sorted].reverse().slice(0, 14), [sorted]);
  const lw = latestWeight(weightLogs);
  const sw = startingWeight(weightLogs);
  const avg7 = averageLast7Days(weightLogs);
  const change = lw !== null && sw !== null ? Math.round((lw - sw) * 10) / 10 : null;
  if (!ready) return <LoadingIndicator />;
  const onSave = async () => {
    const n = Number(weight.replace(",", "."));
    if (!Number.isFinite(n) || n <= 0) return;
    if (await upsertWeightForDate(date, n)) { setWeight(""); setSaved(true); }
  };
  return (
    <div className="page-stack">
      <PageHeader eyebrow="A LITTLE PROGRESS, EVERY DAY" title="몸의 변화" description="숫자 하나보다 중요한 건, 꾸준히 쌓이는 나의 흐름이에요." />
      <div className="weight-stat-grid">
        {[{ label: "최근 체중", value: lw, note: sorted.at(-1)?.date ?? "아직 기록 없음", featured: true }, { label: "시작 체중", value: sw, note: sorted[0]?.date ?? "첫 기록을 남겨보세요" }, { label: "시작 대비 변화", value: change === null ? null : `${change > 0 ? "+" : ""}${change}`, note: "첫 기록과 최근 기록 비교" }, { label: "최근 7개 기록 평균", value: avg7 === null ? null : avg7.toFixed(1), note: "기록이 있는 날짜 기준" }].map((stat) => <div key={stat.label} className={`weight-stat ${stat.featured ? "weight-stat-featured" : ""}`}><p>{stat.label}</p><strong>{stat.value ?? "—"}<small>kg</small></strong><span>{stat.note}</span></div>)}
      </div>
      <div className="weight-main-grid">
        <Card className="weight-chart-card"><div className="section-heading"><div><p className="eyebrow">YOUR BODY, YOUR PACE</p><h2>체중의 흐름</h2></div><span className="chart-range">최근 30일 / 기록 구간</span></div>{weightLogs.length === 0 ? <div className="chart-empty"><Icon name="chart" size={36} /><p>첫 체중을 기록하면<br />나의 변화가 그래프로 이어져요.</p></div> : <><div className="weight-chart-wrap"><WeightTrendChart data={chartData} /></div><div className="chart-legend"><span><i />체중</span><span><i />7일 이동 평균</span></div></>}</Card>
        <Card className="weight-entry-card"><span className="entry-icon"><Icon name="scale" size={25} /></span><h2>오늘의 나를 기록해요</h2><p className="muted">같은 시간, 같은 조건에서 기록해 보세요.</p><form onSubmit={(event) => { event.preventDefault(); void onSave(); }}><label htmlFor="weight-date">기록 날짜</label><input id="weight-date" type="date" required value={date} onChange={(event) => { setDate(event.target.value); setSaved(false); }} /><label htmlFor="weight-value">체중</label><div className="weight-unit-input"><input id="weight-value" type="number" inputMode="decimal" min="0.1" step="any" required value={weight} placeholder={String(weightLogs.find((log) => log.date === date)?.weight ?? "예: 78.5")} onChange={(event) => { setWeight(event.target.value); setSaved(false); }} /><span>kg</span></div><button type="submit" className="btn-primary"><Icon name="plus" size={17} /> 체중 기록하기</button>{saved && <p className="weight-save-status" role="status"><Icon name="check" size={15} /> 체중을 저장했어요.</p>}</form></Card>
      </div>
      {recent.length > 0 && <Card className="weight-recent"><div className="section-heading"><h2>최근 기록</h2><span className="muted">최근 {recent.length}개</span></div><ul>{recent.map((log) => <li key={log.id}><span className="weight-record-icon"><Icon name="scale" size={18} /></span><span className="weight-record-date">{log.date}</span><strong>{log.weight}<small> kg</small></strong><button type="button" className="quiet-danger" aria-label={`${log.date} 체중 기록 삭제`} onClick={() => { if (confirm("이 체중 기록을 삭제할까요?")) void deleteWeightLog(log.id); }}>삭제</button></li>)}</ul></Card>}
    </div>
  );
}
