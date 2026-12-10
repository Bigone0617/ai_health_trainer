"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/providers/auth-provider";
import { migrationUiResolvedKey } from "@/lib/storageKeys";
import { Icon } from "./Icon";
function displayIdentity(user: {email?: string | null; user_metadata?: Record<string, unknown>; id: string}): string {
  if (user.email) return user.email;
  const name = user.user_metadata?.full_name;
  if (typeof name === "string" && name.trim()) return name;
  const provider = user.user_metadata?.provider;
  if (typeof provider === "string" && provider.trim()) return provider;
  return user.id.slice(0, 8);
}
export function AccountStrip() {
  const pathname = usePathname();
  const {user, loading, supabaseConfigured, signOut} = useAuth();
  const handleLogout = async () => {
    if (user?.id && typeof window !== "undefined") {
      localStorage.removeItem(migrationUiResolvedKey(user.id));
      sessionStorage.removeItem("nextset:migrationPromptSessionDismissed");
    }
    await signOut();
  };
  if (pathname === "/login") return null;
  if (loading) return <div className="account-strip" role="status"><span className="status-dot" />계정 확인 중…</div>;
  return <div className={`account-strip ${user ? "is-synced" : ""}`}><div className="account-message"><Icon name={user ? "cloud" : "user"} size={16} /><strong>{user ? "클라우드 동기화" : "게스트 모드"}</strong><span className="account-detail">{user ? displayIdentity(user) : "기록은 이 기기에 보관돼요."}</span></div>{user ? <button type="button" onClick={() => void handleLogout()} className="account-action">로그아웃<Icon name="logout" size={14} /></button> : supabaseConfigured ? <Link href="/login" className="account-action">로그인해 동기화<Icon name="arrow-right" size={14} /></Link> : <Link href="/settings" className="account-action">기록 백업<Icon name="arrow-right" size={14} /></Link>}</div>;
}
