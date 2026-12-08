"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { LoadingIndicator } from "@/components/LoadingIndicator";

type RunWithLoading = <T>(message: string, task: () => Promise<T>) => Promise<T>;
const AsyncLoadingContext = createContext<RunWithLoading | null>(null);

function SavingDialog({ message }: { message: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="작업 진행 중"
      onCancel={(event) => event.preventDefault()}
      className="fixed inset-0 m-auto max-w-[calc(100%-2rem)] rounded-2xl border border-zinc-200 bg-white px-6 py-5 text-zinc-900 shadow-xl backdrop:bg-black/40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
    >
      <LoadingIndicator inline message={message} />
    </dialog>
  );
}

export function AsyncLoadingProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Array<{ id: symbol; message: string }>>([]);
  const run = useCallback<RunWithLoading>(async (message, task) => {
    const id = Symbol();
    setPending((previous) => [...previous, { id, message }]);
    try {
      return await task();
    } finally {
      setPending((previous) => previous.filter((item) => item.id !== id));
    }
  }, []);

  return (
    <AsyncLoadingContext.Provider value={run}>
      {children}
      {pending.length > 0 && <SavingDialog message={pending[0].message} />}
    </AsyncLoadingContext.Provider>
  );
}

export function useAsyncLoading(): RunWithLoading {
  const run = useContext(AsyncLoadingContext);
  if (!run) throw new Error("AsyncLoadingProvider가 필요합니다.");
  return run;
}
