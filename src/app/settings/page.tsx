"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEventHandler } from "react";
import { Card } from "@/components/Card";
import { PageHeader } from "@/components/PageHeader";
import { Icon } from "@/components/Icon";
import { RestDurationForm } from "@/components/RestDurationForm";
import { restSecondsBounds } from "@/lib/restTimerSettings";
import { parseNextSetBackup } from "@/lib/nextsetBackup";
import { useNextSet } from "@/providers/nextset-provider";

export default function SettingsPage() {
  const router = useRouter();
  const {
    ready,
    exportJson,
    importJson,
    resetAllData,
    applyDefaultRoutinesAndSchedule,
  } = useNextSet();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);
  const [status, setStatus] = useState<string | null>(null);
  const onRestSaved = (seconds: number) => {
    if (new URLSearchParams(window.location.search).get("from") === "workout") {
      router.replace("/workout/today", { scroll: false });
      return;
    }
    setStatus(`쉬는 시간을 ${seconds}초로 저장했어요.`);
  };

  const runDataAction = async (action: () => Promise<void>, fallback: string) => {
    if (operation.current || !ready) return;
    operation.current = true;
    setBusy(true);
    setStatus(null);
    try {
      await action();
    } catch {
      setStatus(fallback);
    } finally {
      operation.current = false;
      setBusy(false);
    }
  };

  const onExport = () => runDataAction(async () => {
    const blob = new Blob([await exportJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nextset-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("백업 파일을 내려받았어요.");
  }, "백업을 내려받지 못했어요. 연결을 확인하고 다시 시도해 주세요.");

  const onPickFile = () => fileRef.current?.click();

  const onFile: ChangeEventHandler<HTMLInputElement> = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await runDataAction(async () => {
      const text = await file.text();
      let preview;
      try {
        preview = parseNextSetBackup(text);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "백업 파일을 확인해 주세요.");
        return;
      }
      const scheduled = Object.values(preview.weeklySchedule).filter(Boolean).length;
      const confirmed = confirm(
        `현재 사용 중인 저장소의 루틴·스케줄·운동 기록·체중을 모두 이 백업으로 교체할까요?\n` +
        `백업 내용: 루틴 ${preview.routines.length}개, 배정 ${scheduled}일, 운동 기록 ${preview.workoutSessions.length}건, 체중 ${preview.weightLogs.length}건.\n` +
        "기존 데이터가 필요하면 먼저 JSON으로 내려받아 주세요."
      );
      if (!confirmed) return;
      await importJson(text);
      setStatus("가져오기가 끝났어요. 화면에 반영됐어요.");
    }, "가져오기에 실패했어요. 연결을 확인하고 다시 시도해 주세요.");
  };

  return (
    <div className="page-stack settings-page">
      <PageHeader eyebrow="MAKE IT YOURS" title="설정 · 데이터" description="운동의 페이스도, 기록의 관리도 나에게 맞게." action={<Link href="/" className="btn-secondary"><Icon name="home" size={16} /> 홈으로</Link>} />
      <div className="settings-grid">

      <Card id="rest-timer" className="settings-card settings-timer">
        <div className="settings-label"><Icon name="clock" size={20} /><span>WORKOUT PREFERENCES</span></div>
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
          세트 사이, 나만의 휴식
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          세트 완료 체크 시 돌아가는 휴식 타이머 길이예요.{" "}
          {restSecondsBounds.min}~{restSecondsBounds.max}초 사이로 맞출 수
          있어요.
        </p>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          휴식이 끝나면 브라우저 알림을 띄울 수 있어요. 처음 세트 완료를 누를 때
          알림 허용을 물어보면 허용해 주세요. 다른 앱을 보는 중에도 알림이 가려면
          OS·브라우저가 백그라운드 탭을 허용하는 경우가 많고, 일부 환경(특히
          일반 Safari 탭)에서는 제한될 수 있어요.
        </p>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          변경한 시간은 다음 세트를 완료할 때부터 적용돼요.
        </p>
        <RestDurationForm onSaved={onRestSaved} />
      </Card>

      <Card className="settings-card">
        <div className="settings-label"><Icon name="dumbbell" size={20} /><span>ROUTINE RESET</span></div>
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
          기본 루틴으로 다시 시작
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          현재 루틴과 주간 스케줄을 기본 6개 루틴·월~토 일정으로 교체해요.
          직접 만든 루틴과 삭제한 기본 루틴의 제외 목록은 초기화됩니다.
          운동 기록·체중·쉬는 시간은 그대로 유지돼요.
        </p>
        <button
          type="button"
          className="mt-4 min-h-[48px] w-full rounded-xl border border-amber-300 bg-amber-50 text-sm font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100 dark:hover:bg-amber-950/70"
          disabled={busy || !ready}
          onClick={() => {
            if (
              confirm(
                "저장된 루틴과 주간 스케줄을 앱에 들어 있는 기본 6개 루틴(월~토)으로 바꿀까요? 지금 만든 루틴은 사라져요. (운동 기록·체중은 유지)"
              )
            ) {
              void runDataAction(async () => {
                await applyDefaultRoutinesAndSchedule();
                setStatus("기본 루틴과 스케줄을 적용했어요. 루틴 탭에서 확인해 주세요.");
              }, "기본 루틴과 스케줄을 적용하지 못했어요. 다시 시도해 주세요.");
            }
          }}
        >
          기본 루틴으로 다시 넣기
        </button>
      </Card>

      <Card className="settings-card settings-backup">
        <div className="settings-label"><Icon name="cloud" size={20} /><span>YOUR DATA, YOUR CONTROL</span></div>
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
          소중한 기록, 따로 보관하기
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          JSON으로 백업하거나 파일에서 복원해요. 가져오기는 루틴·스케줄·운동
          기록·체중 기록을 모두 덮어써요.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={busy || !ready}
            onClick={onExport}
            className="min-h-[48px] flex-1 rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            JSON 내보내기
          </button>
          <button
            type="button"
            disabled={busy || !ready}
            onClick={onPickFile}
            className="min-h-[48px] flex-1 rounded-xl border border-zinc-200 text-sm font-semibold text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-50 dark:hover:bg-zinc-800"
          >
            JSON 가져오기
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={onFile}
          />
        </div>
      </Card>

      <Card className="settings-card settings-danger border-red-200 dark:border-red-900">
        <div className="settings-label"><Icon name="settings" size={20} /><span>DATA RESET</span></div>
        <h2 className="text-sm font-semibold text-red-800 dark:text-red-300">
          전체 초기화
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          현재 사용 중인 저장소의 NextSet 데이터를 모두 지워요. 로그인 중이면 계정의 클라우드 데이터가 대상이에요. 필요하면 먼저
          보내기로 백업하세요.
        </p>
        <button
          type="button"
          className="mt-4 min-h-[48px] w-full rounded-xl border border-red-300 bg-red-50 text-sm font-semibold text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200 dark:hover:bg-red-950/70"
          disabled={busy || !ready}
          onClick={() => {
            if (
              confirm(
                "현재 사용 중인 저장소의 NextSet 데이터를 모두 지울까요? 되돌릴 수 없어요."
              )
            ) {
              void runDataAction(async () => {
                await resetAllData();
                setStatus("모든 데이터를 지웠어요.");
              }, "데이터를 삭제하지 못했어요. 다시 시도해 주세요.");
            }
          }}
        >
          전체 데이터 삭제
        </button>
      </Card>

      </div>
      {busy && <p role="status" className="text-center text-sm text-zinc-500">처리 중이에요…</p>}
      {status && (
        <p role="status" className="text-center text-sm text-zinc-600 dark:text-zinc-400">
          {status}
        </p>
      )}
    </div>
  );
}
