"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./Icon";
export const navigationItems: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "대시보드", icon: "home" },
  { href: "/routines", label: "나의 루틴", icon: "dumbbell" },
  { href: "/schedule", label: "주간 스케줄", icon: "calendar" },
  { href: "/weight", label: "체중 관리", icon: "scale" },
  { href: "/history", label: "운동 기록", icon: "chart" },
];
export function BottomNav() {
  const pathname = usePathname();
  return <nav className="bottom-nav" aria-label="모바일 주요 메뉴">{navigationItems.map(({href, label, icon}) => {
    const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
    return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`bottom-nav-link ${active ? "is-active" : ""}`}><Icon name={icon} size={21} /><span>{label === "대시보드" ? "홈" : label.replace("나의 ", "").replace("주간 ", "")}</span></Link>;
  })}</nav>;
}
