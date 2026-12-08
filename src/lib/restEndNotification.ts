const REST_END_TAG = "nextset-rest-end";

let registrationAttempt: Promise<ServiceWorkerRegistration | null> | undefined;
let currentDeadline: number | undefined;
let scheduleRevision = 0;

export function restNotificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

/** 사용자 제스처 직후 호출하는 것이 권한 요청에 유리함 */
export function requestRestNotificationPermissionIfDefault(): void {
  if (!restNotificationsSupported()) return;
  if (Notification.permission !== "default") return;
  void Notification.requestPermission().catch(() => {});
}

export function registerRestTimerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return Promise.resolve(null);
  }

  registrationAttempt ??= navigator.serviceWorker
    .register("/sw.js", { scope: "/" })
    .catch(() => {
      registrationAttempt = undefined;
      return null;
    });

  return registrationAttempt;
}

async function getRestWorker(): Promise<ServiceWorker | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }

  // Unlike navigator.serviceWorker.ready, this resolves when registration
  // is unsupported or has failed instead of indefinitely blocking fallback.
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg?.active?.state === "activated" ? reg.active : null;
}

function sendScheduleCommand(
  message: { type: "REST_START"; endsAt: number } | { type: "REST_CANCEL" },
  revision: number,
): void {
  void (async () => {
    try {
      let worker = await getRestWorker();
      if (!worker && message.type === "REST_START") {
        const reg = await registerRestTimerServiceWorker();
        const activating = reg?.installing ?? reg?.waiting ?? reg?.active;
        if (activating && activating.state !== "activated") {
          await new Promise<void>((resolve) => {
            const checkState = () => {
              if (activating.state === "activated" || activating.state === "redundant") {
                window.clearTimeout(timeout);
                activating.removeEventListener("statechange", checkState);
                resolve();
              }
            };
            const timeout = window.setTimeout(() => {
              activating.removeEventListener("statechange", checkState);
              resolve();
            }, 3000);
            activating.addEventListener("statechange", checkState);
            checkState();
          });
        }
        worker = await getRestWorker();
      }
      if (revision === scheduleRevision) worker?.postMessage(message);
    } catch {
      // The in-page timer still works when the worker is unavailable.
    }
  })();
}

export function scheduleRestEndInServiceWorker(endsAt: number): void {
  currentDeadline = endsAt;
  sendScheduleCommand({ type: "REST_START", endsAt }, ++scheduleRevision);
}

export function cancelRestEndInServiceWorker(): void {
  currentDeadline = undefined;
  sendScheduleCommand({ type: "REST_CANCEL" }, ++scheduleRevision);
}

export async function showRestEndedNotification(
  endsAt: number | undefined = currentDeadline
): Promise<void> {
  if (!restNotificationsSupported() || Notification.permission !== "granted") {
    return;
  }
  const title = "휴식 끝";
  const options: NotificationOptions = {
    body: "쉬는 시간이 끝났어요.",
    tag: REST_END_TAG,
  };

  try {
    const worker = await getRestWorker();
    if (worker && endsAt !== undefined) {
      // The page and worker may hit the deadline together. Send both
      // completion paths through the same deduplication logic when possible.
      worker.postMessage({ type: "REST_FINISH", endsAt });
      return;
    }
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration("/");
      if (registration?.active) {
        await registration.showNotification(title, options);
        return;
      }
    }
  } catch {
    // Try a normal browser notification if the worker path failed.
  }

  try {
    new Notification(title, options);
  } catch {
    // Some mobile browsers allow Web Notifications only from a worker.
  }
}
