"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountStrip } from "./AccountStrip";
import { BottomNav, navigationItems } from "./BottomNav";
import { MigrationGate } from "./MigrationGate";
import { Icon } from "./Icon";
export function AppFrame({children}: {children: ReactNode}) {
  const pathname = usePathname();
  const [dark, setDark] = useState(false);
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem("nextset:theme"); } catch { /* Optional preference. */ }
    const preferred = saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = preferred ? "dark" : "light";
    queueMicrotask(() => setDark(preferred));
  }, []);
  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    try { localStorage.setItem("nextset:theme", next ? "dark" : "light"); } catch { /* Optional preference. */ }
  }
  const activeLabel = navigationItems.find(({href}) => href === "/" ? pathname === "/" : pathname.startsWith(href))?.label ?? (pathname.startsWith("/workout") ? "오늘 운동" : pathname === "/login" ? "계정 연결" : "설정");
  return <div className="app-shell">
    <a href="#main-content" className="skip-link">본문으로 이동</a>
    <aside className="desktop-sidebar">
      <Link href="/" className="brand" aria-label="NextSet 홈"><span className="brand-symbol"><Icon name="dumbbell" size={23} /></span>NextSet<span className="brand-dot">.</span></Link>
      <p className="sidebar-label">YOUR TRAINING SPACE</p>
      <nav className="sidebar-nav" aria-label="데스크톱 주요 메뉴">{navigationItems.map(({href,label,icon}) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`sidebar-link ${active ? "is-active" : ""}`}><Icon name={icon} /><span>{label}</span>{active && <span className="nav-active-dot" />}</Link>;
      })}</nav>
      <div className="sidebar-bottom"><div className="sidebar-note"><Icon name="leaf" size={26} /><p>작은 기록이<br />큰 변화를 만듭니다.</p><span>EVERY SET COUNTS.</span></div><Link href="/settings" className={`sidebar-link ${pathname === "/settings" ? "is-active" : ""}`} aria-current={pathname === "/settings" ? "page" : undefined}><Icon name="settings" /><span>설정 및 데이터</span></Link><p className="sidebar-footer">BUILT FOR YOUR NEXT SET</p></div>
    </aside>
    <div className="app-workspace"><header className="topbar">
      <Link href="/" className="brand mobile-brand"><span className="brand-symbol"><Icon name="dumbbell" size={21} /></span>NextSet<span className="brand-dot">.</span></Link>
      <div className="breadcrumbs"><span>나의 트레이닝</span><Icon name="chevron-right" size={14} /><strong>{activeLabel}</strong></div>
      <div className="topbar-actions"><span className="topbar-motto">A LITTLE BETTER, EVERY DAY.</span><button className="icon-button" onClick={toggleTheme} type="button" aria-label={dark ? "라이트 모드로 전환" : "다크 모드로 전환"}><Icon name={dark ? "sun" : "moon"} /></button><Link href="/settings" className="profile-button" aria-label="설정 및 데이터"><Icon name="user" size={18} /></Link></div>
    </header><main id="main-content" className="app-content"><AccountStrip />{children}<footer className="content-footer"><span>NextSet — 오늘의 노력이 내일의 나를 만듭니다.</span><span>ONE SET AT A TIME.</span></footer></main></div>
    <MigrationGate /><BottomNav />
  </div>;
}
