import type { CSSProperties } from "react";
const paths = {
  home: "m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
  dumbbell: "m6 4-2 2 14 14 2-2M4 10l6-6M14 20l6-6M2 7l5-5M17 22l5-5M9 15l6-6",
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 14h2M14 14h2M8 18h2",
  scale: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 8a6 6 0 0 1 8 0l-4 5ZM12 10l2-3",
  chart: "M4 3v17h17M8 15l4-5 4 3 5-7",
  settings: "M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  "arrow-right": "M4 12h16m-6-6 6 6-6 6", "arrow-up-right": "M6 18 18 6M6 6h12v12",
  plus: "M12 5v14M5 12h14", check: "m5 12 4 4L19 6",
  "chevron-right": "m9 5 7 7-7 7", "chevron-left": "m15 5-7 7 7 7",
  clock: "M12 8v4l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  cloud: "M7 18a5 5 0 1 1 1-10 7 7 0 0 1 13 4 3 3 0 0 1-1 6ZM9 13l3-3 3 3M12 10v8",
  user: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 8 0 0 1 16 0v2",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1",
  moon: "M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z",
  share: "M12 16V3m-4 4 4-4 4 4M6 11H4v10h16V11h-2",
  leaf: "M20 3C6 2 2 9 6 16c7 5 15-1 14-13ZM4 21l11-11",
  target: "M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12l9-9M16 3h5v5",
  logout: "M9 4H4v16h5M9 12h12m-4-4 4 4-4 4", menu: "M4 6h16M4 12h16M4 18h16", close: "m6 6 12 12M6 18 18 6",
} as const;
export type IconName = keyof typeof paths;
/** Decorative icons inherit text color; label the parent control. */
export function Icon({name, size = 20, className, style}: {name: IconName; size?: number; className?: string; style?: CSSProperties}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} style={style}><path d={paths[name]} /></svg>;
}
