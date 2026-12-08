"use client";

import { useEffect, useRef, useState } from "react";
import {
  clampRestSeconds,
  DEFAULT_REST_SECONDS,
  loadRestSeconds,
  restSecondsBounds,
  saveRestSeconds,
} from "@/lib/restTimerSettings";

const PRESETS = [60, 90, 120, 180] as const;

export function RestDurationForm({
  initialSeconds,
  onSaved,
  onCancel,
}: {
  initialSeconds?: number;
  onSaved: (seconds: number) => void;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState(String(initialSeconds ?? DEFAULT_REST_SECONDS));
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Restore browser-only settings after hydration.
    if (initialSeconds === undefined) setDraft(String(loadRestSeconds()));
  }, [initialSeconds]);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const value = Number(draft);
        if (!Number.isFinite(value) || !draft.trim()) {
          setError("쉬는 시간을 초 단위로 입력해 주세요.");
          return;
        }
        const seconds = clampRestSeconds(value);
        try {
          saveRestSeconds(seconds);
        } catch {
          setError("쉬는 시간을 저장하지 못했어요. 다시 시도해 주세요.");
          return;
        }
        setDraft(String(seconds));
        setError(null);
        onSaved(seconds);
      }}
    >
      <div className="mt-3 flex flex-wrap gap-2">
        {PRESETS.map((seconds) => (
          <button
            key={seconds}
            type="button"
            aria-pressed={draft === String(seconds)}
            onClick={() => {
              setDraft(String(seconds));
              setError(null);
            }}
            className={`min-h-[44px] rounded-lg border px-3 text-sm font-semibold ${
              draft === String(seconds)
                ? "border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/40 dark:text-emerald-100"
                : "border-zinc-200 text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"
            }`}
          >
            {seconds}초
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
          직접 입력 (초)
          <input
            ref={input}
            required
            type="number"
            inputMode="numeric"
            min={restSecondsBounds.min}
            max={restSecondsBounds.max}
            className="min-h-[48px] rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-base dark:border-zinc-700 dark:bg-zinc-950"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setError(null);
            }}
          />
        </label>
        <div className={onCancel ? "grid grid-cols-2 gap-2" : undefined}>
          {onCancel && (
            <button type="button" onClick={onCancel} className="min-h-[48px] rounded-xl border border-zinc-200 px-4 text-sm font-semibold dark:border-zinc-700">
              취소
            </button>
          )}
          <button
            type="submit"
            className="min-h-[48px] w-full rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            저장
          </button>
        </div>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
    </form>
  );
}
