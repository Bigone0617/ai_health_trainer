/* global self, clearTimeout, setTimeout */
const TAG = "nextset-rest-end";
const MAX_REST_MS = 600_000;
const COMPLETED_TTL_MS = MAX_REST_MS * 2;

const pendingByClient = new Map();
const completedDeadlines = new Map();

function cancelRestSchedule(clientId) {
  const task = pendingByClient.get(clientId);
  if (!task) return;
  pendingByClient.delete(clientId);
  clearTimeout(task.timer);
  task.resolve();
}

async function notifyOnce(endsAt) {
  const now = Date.now();
  for (const [deadline, completedAt] of completedDeadlines) {
    if (now - completedAt > COMPLETED_TTL_MS) completedDeadlines.delete(deadline);
  }
  if (completedDeadlines.has(endsAt)) return;
  completedDeadlines.set(endsAt, now);
  try {
    await self.registration.showNotification("휴식 끝", {
      body: "쉬는 시간이 끝났어요.",
      tag: TAG,
    });
  } catch {
    completedDeadlines.delete(endsAt);
  }
}

function scheduleRest(clientId, endsAt) {
  if (pendingByClient.get(clientId)?.endsAt === endsAt) {
    return Promise.resolve();
  }
  cancelRestSchedule(clientId);
  return new Promise((resolve) => {
    const finish = () => {
      const task = pendingByClient.get(clientId);
      if (!task || task.endsAt !== endsAt) return;
      const delay = endsAt - Date.now();
      if (delay > 0) {
        task.timer = setTimeout(finish, Math.min(delay, MAX_REST_MS));
        return;
      }
      pendingByClient.delete(clientId);
      void notifyOnce(endsAt).finally(resolve);
    };

    const timer = setTimeout(finish, Math.max(0, endsAt - Date.now()));
    pendingByClient.set(clientId, { endsAt, timer, resolve });
  });
}

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("message", (event) => {
  const data = event.data;
  const clientId = event.source?.id;
  if (!data || typeof data !== "object" || !clientId) return;

  if (data.type === "REST_CANCEL") {
    cancelRestSchedule(clientId);
    return;
  }

  const now = Date.now();
  if (!Number.isFinite(data.endsAt) || data.endsAt < now - COMPLETED_TTL_MS ||
      data.endsAt > now + MAX_REST_MS) return;

  if (data.type === "REST_START") {
    // Extend the event for this short timer. Browsers and operating systems
    // may still suspend or terminate the worker when backgrounded.
    event.waitUntil(scheduleRest(clientId, data.endsAt));
  } else if (data.type === "REST_FINISH" && data.endsAt <= now) {
    if (pendingByClient.get(clientId)?.endsAt === data.endsAt) {
      cancelRestSchedule(clientId);
    }
    event.waitUntil(notifyOnce(data.endsAt));
  }
});
