export function LoadingIndicator({
  message = "불러오는 중…",
  inline = false,
}: {
  message?: string;
  inline?: boolean;
}) {
  return (
    <div
      role="status"
      aria-atomic="true"
      className={inline
        ? "flex items-center gap-2 text-sm"
        : "flex min-h-40 flex-1 items-center justify-center gap-3 py-10 text-sm text-zinc-600 dark:text-zinc-300"}
    >
      <span aria-hidden="true" className="size-5 shrink-0 rounded-full border-2 border-emerald-600/30 border-t-emerald-600 motion-safe:animate-spin dark:border-emerald-300/30 dark:border-t-emerald-300" />
      <span>{message}</span>
    </div>
  );
}
