import { MongoBackend } from "@agendajs/mongo-backend";
import { Agenda, backoffStrategies } from "agenda";
import { voteReminder } from "./jobs/daily";
import { reminderHandler } from "./jobs/reminder";
import { autoCloseHandler } from "./jobs/autoClose";
import type { mongo } from "mongoose";

let agenda: Agenda | null = null;

/**
 * Creates Agenda and registers the job definitions. Does NOT start processing:
 * jobs need a logged-in Discord client, so call {@link startAgenda} from the
 * client's ready event. (Starting earlier made reminders that were overdue
 * after a restart run against a client that wasn't connected yet - they failed,
 * and a failed one-off job is never run again.)
 */
export async function initializeAgenda(db: mongo.Db) {
  // The backend connects on construction, no extra `agenda.db.connect()` needed.
  agenda = new Agenda({
    backend: new MongoBackend({ mongo: db }),
    processEvery: 30_000,
    maxConcurrency: 3,
    defaultLockLimit: 0,
    // A job that holds its lock longer than this may be picked up a second time
    defaultLockLifetime: 5 * 60_000,
  });

  agenda.define("voteReminder", voteReminder);
  agenda.define<{ postId: string; userId: string }>(
    "postReminder",
    reminderHandler,
    {
      // A failed one-off job is otherwise never retried (nextRunAt becomes null).
      // Retry transient Discord/network failures after 1, 2, 4, ... minutes (max 8 tries).
      backoff: backoffStrategies.exponential({
        delay: 60_000,
        factor: 2,
        maxRetries: 8,
        maxDelay: 30 * 60_000,
      }),
      removeOnComplete: true,
    },
  );

  agenda.define<{ postId: string; userId: string }>(
    "postAutoClose",
    autoCloseHandler,
    {
      backoff: backoffStrategies.exponential({
        delay: 60_000,
        factor: 2,
        maxRetries: 8,
        maxDelay: 30 * 60_000,
      }),
      removeOnComplete: true,
    },
  );

  // Daily at 08:00 UTC (= 09:00 UTC+1). Timezone is pinned so it doesn't depend on the host.
  await agenda.every("0 8 * * *", "voteReminder", undefined, {
    timezone: "UTC",
  });
}

/** Starts processing jobs. Call once the Discord client is ready. */
export async function startAgenda() {
  await getAgenda().start();
  console.info("Agenda scheduler started");
}

export function getAgenda() {
  if (!agenda) {
    throw new AgendaNotInitializedError();
  }
  return agenda;
}

export async function gracefulShutdown() {
  if (agenda) {
    await agenda.stop(false);
    console.info("Agenda scheduler stopped gracefully");
  }
}

export class AgendaNotInitializedError extends Error {
  constructor() {
    super("Agenda has not been initialized yet.");
    this.name = "AgendaNotInitializedError";
  }
}
