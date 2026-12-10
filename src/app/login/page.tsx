"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "@/components/Icon";
import { useAuth } from "@/providers/auth-provider";

function LoginContent() {
  const { signInWithOAuth, supabaseConfigured } = useAuth();
  const searchParams = useSearchParams();
  const err = searchParams.get("error");
  const [busy, setBusy] = useState(false);

  const onOAuth = async (provider: "google" | "kakao") => {
    if (!supabaseConfigured) return;
    setBusy(true);
    try {
      await signInWithOAuth(provider);
    } catch {
      setBusy(false);
    }
  };

  return (
    <div className="login-layout">
      <section className="login-story">
        <span className="eyebrow">YOUR NEXT CHAPTER</span>
        <h1>꾸준한 나를 위한,<br />다음 한 세트.</h1>
        <p>작은 기록이 모여 큰 변화를 만들어요.<br />NextSet과 나만의 페이스를 이어가세요.</p>
        <div className="login-art" aria-hidden="true">
          <div className="login-orbit login-orbit-one" />
          <div className="login-orbit login-orbit-two" />
          <div className="login-art-icon"><Icon name="dumbbell" size={72} /></div>
          <span className="login-art-note">ONE MORE. ONE BETTER.</span>
        </div>
        <div className="login-story-footer"><span>NextSet</span><span>나를 위한 운동 기록</span></div>
      </section>
      <section className="login-form-panel" aria-labelledby="login-title">
        <div className="training-icon"><Icon name="cloud" size={26} /></div>
        <p className="eyebrow">KEEP YOUR PROGRESS</p>
        <h2 id="login-title">어디서든, 나의 기록.</h2>
        <p className="muted">로그인하면 루틴과 운동 기록, 체중을<br className="hidden sm:block" /> 다른 기기에서도 이어갈 수 있어요.</p>
        <ul className="login-benefits">
          <li><Icon name="check" size={17} /> 내 운동 기록을 안전하게 백업</li>
          <li><Icon name="check" size={17} /> 기기가 바뀌어도 같은 루틴으로</li>
          <li><Icon name="check" size={17} /> 로그인 없이도 바로 시작</li>
        </ul>
        {err === "auth" && (
          <p role="alert" className="training-notice training-notice-warning">로그인을 완료하지 못했어요. 다시 시도해 주세요.</p>
        )}
        {!supabaseConfigured && (
          <p className="training-notice">지금은 게스트로 이용할 수 있어요. 기록은 이 기기에 저장됩니다.</p>
        )}
        <button
          type="button"
          disabled={!supabaseConfigured || busy}
          onClick={() => onOAuth("kakao")}
          className="login-kakao"
          aria-busy={busy}
        >
          <span aria-hidden="true" className="kakao-bubble" />
          {busy ? "로그인 연결 중…" : "Kakao로 계속하기"}
        </button>
        <Link href="/" className="btn-secondary login-guest">게스트로 계속하기 <Icon name="arrow-right" size={17} /></Link>
        <p className="login-privacy">게스트의 기록은 이 브라우저에만 저장돼요.<br />설정에서 백업 파일을 내려받을 수 있어요.</p>
      </section>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-zinc-500">
          불러오는 중…
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
