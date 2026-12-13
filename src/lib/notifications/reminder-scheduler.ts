import { processDueCustomReminders } from "@/lib/notifications/process-reminders";
import { processDueMeetingReminders } from "@/lib/chat/meetings";

const SCHEDULER_INTERVAL_MS = 30_000;

const globalForScheduler = globalThis as unknown as {
  __taskquayReminderSchedulerTimer?: ReturnType<typeof setInterval>;
  __taskquayReminderSchedulerInFlight?: boolean;
};

async function runSchedulerTick(): Promise<void> {
  if (globalForScheduler.__taskquayReminderSchedulerInFlight) return;
  globalForScheduler.__taskquayReminderSchedulerInFlight = true;
  try {
    await Promise.all([
      processDueCustomReminders(),
      processDueMeetingReminders({ respectThrottle: true }),
    ]);
  } catch {
    // ignore transient DB/network errors; next tick will retry
  } finally {
    globalForScheduler.__taskquayReminderSchedulerInFlight = false;
  }
}

/**
 * Ensures a single server-side interval checks due task, personal to-do,
 * and meeting reminders and pushes them via SSE/Web Push/Webhooks without
 * requiring client-side notification polling.
 */
export function ensureReminderSchedulerStarted(): void {
  if (globalForScheduler.__taskquayReminderSchedulerTimer) return;

  const timer = setInterval(() => {
    void runSchedulerTick();
  }, SCHEDULER_INTERVAL_MS);

  timer.unref?.();
  globalForScheduler.__taskquayReminderSchedulerTimer = timer;
}
