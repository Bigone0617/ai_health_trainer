"use client";

import Link from "next/link";
import { LoadingIndicator } from "@/components/LoadingIndicator";
import { PageHeader } from "@/components/PageHeader";
import { Icon } from "@/components/Icon";
import { SCHEDULE_DAYS } from "@/lib/scheduleLabels";
import { getScheduleDayKey } from "@/lib/dateUtils";
import { useNextSet } from "@/providers/nextset-provider";

const DAY_EN = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

export default function SchedulePage() {
  const { ready, routines, weeklySchedule, setScheduleDay } = useNextSet();
  if (!ready) return <LoadingIndicator />;
  const today = getScheduleDayKey(new Date());
  const trainingDays = SCHEDULE_DAYS.filter(({ key }) => weeklySchedule[key] && routines.some((r) => r.id === weeklySchedule[key])).length;
  return (
    <div className="page-stack">
      <PageHeader eyebrow="MAKE ROOM FOR YOURSELF" title="나의 일주일" description="운동하는 날도, 쉬어 가는 날도 모두 계획의 일부예요." action={<Link href="/routines" className="btn-secondary">루틴 관리 <Icon name="arrow-up-right" size={17} /></Link>} />
      <div className="schedule-overview"><span className="schedule-overview-icon"><Icon name="calendar" size={28} /></span><div><h2>작은 계획이 만드는 꾸준한 변화</h2><p>운동 <strong>{trainingDays}일</strong><span>·</span>휴식 <strong>{7 - trainingDays}일</strong></p></div><span className="schedule-save-note"><Icon name="check" size={15} /> 선택하면 바로 저장</span></div>
      <div className="schedule-list">
        {SCHEDULE_DAYS.map(({ key, label }, index) => {
          const value = weeklySchedule[key] ?? "";
          const routine = routines.find((r) => r.id === value);
          const isToday = today === key;
          return <section key={key} className={`schedule-row ${isToday ? "schedule-row-today" : ""}`}><div className="schedule-day"><span>{DAY_EN[index]}</span><strong>{label.slice(0, 1)}</strong></div><div className="schedule-field"><label htmlFor={`day-${key}`}>{label} 루틴 {isToday && <span className="today-badge">오늘</span>}</label><select id={`day-${key}`} value={value} onChange={(event) => void setScheduleDay(key, event.target.value || null)}><option value="">휴식</option>{routines.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div><div className="schedule-day-summary">{routine ? <><Icon name="dumbbell" size={18} /><span>운동 {routine.exercises.length}개</span></> : <><Icon name="leaf" size={18} /><span>충분한 회복</span></>}</div></section>;
        })}
      </div>
      <p className="schedule-footnote"><Icon name="leaf" size={16} /> 운동과 회복의 균형을 맞춰, 오래 지속할 수 있는 일주일을 만들어 보세요.</p>
    </div>
  );
}
