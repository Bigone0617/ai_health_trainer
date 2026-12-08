"use client";

import { useEffect, useId, useRef } from "react";
import { RestDurationForm } from "@/components/RestDurationForm";

export function RestDurationDialog({
  initialSeconds,
  onSaved,
  onDismiss,
}: {
  initialSeconds: number;
  onSaved: (seconds: number) => void;
  onDismiss: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useId();
  const description = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  const dismiss = () => {
    ref.current?.close();
    onDismiss();
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={title}
      aria-describedby={description}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      className="fixed inset-x-4 bottom-4 top-auto mx-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-white p-5 text-zinc-900 shadow-xl backdrop:bg-black/50 sm:inset-y-0 sm:my-auto dark:bg-zinc-900 dark:text-zinc-50"
    >
      <h2 id={title} className="text-lg font-semibold">쉬는 시간 변경하기</h2>
      <p id={description} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        변경한 시간은 다음 세트를 완료할 때부터 적용돼요.
      </p>
      <RestDurationForm
        initialSeconds={initialSeconds}
        onCancel={dismiss}
        onSaved={(seconds) => {
          dismiss();
          onSaved(seconds);
        }}
      />
    </dialog>
  );
}
