"use client";

import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { formatLocalDate, formatShortDate, parseLocalDate } from "@/lib/dateUtils";
import type { WeightChartPoint } from "@/lib/weightStats";

export function WeightTrendChart({ data }: { data: WeightChartPoint[] }) {
  if (data.length === 0) return null;
  const chartData = data.map((point) => ({
    ...point,
    timestamp: parseLocalDate(point.date).getTime(),
  }));
  const singleDate = chartData.length === 1 ? chartData[0].timestamp : null;
  const domain: [number | "dataMin", number | "dataMax"] = singleDate !== null
    ? [singleDate - 86400000, singleDate + 86400000]
    : ["dataMin", "dataMax"];
  return (
    <div className="h-56 w-full" role="img" aria-label={`체중 추세 그래프. ${data.length}개 기록, 최근 체중 ${data[data.length - 1].weight} kg`}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 300, height: 224 }}>
        <LineChart data={chartData} margin={{ top: 16, right: 16, left: 0, bottom: 0 }} accessibilityLayer>
          <CartesianGrid strokeDasharray="4 5" stroke="var(--line)" vertical={false} />
          <XAxis dataKey="timestamp" type="number" scale="time" domain={domain} tickFormatter={(value) => new Date(Number(value)).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" })} tick={{ fontSize: 11, fill: "var(--muted)" }} axisLine={false} tickLine={false} tickMargin={12} minTickGap={28} />
          <YAxis domain={["auto", "auto"]} tick={{ fontSize: 11, fill: "var(--muted)" }} width={36} axisLine={false} tickLine={false} tickMargin={8} tickFormatter={(value) => `${value}`} />
          <Tooltip labelFormatter={(label) => formatShortDate(formatLocalDate(new Date(Number(label))))} formatter={(value, name) => [`${Number(value).toFixed(1)} kg`, name === "weight" ? "체중" : "7일 평균"]} contentStyle={{ borderRadius: 12, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--ink)", fontSize: 12, boxShadow: "0 8px 30px #183c3210" }} />
          <Line type="monotone" dataKey="weight" stroke="var(--primary)" strokeWidth={2.5} dot={{ r: 3, fill: "var(--surface)", strokeWidth: 2 }} activeDot={{ r: 5 }} name="weight" />
          <Line type="monotone" dataKey="avg7" stroke="#8c956f" strokeWidth={1.5} strokeDasharray="5 4" dot={false} name="avg7" connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
