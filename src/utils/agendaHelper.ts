import dayjs from "dayjs";
// @ts-ignore - We dont use AgendaNotInitializedError here but we need to import it
import { type AgendaNotInitializedError, getAgenda } from "../scheduler/agenda";
import type { JobsResult } from "agenda";
import { SupportPost } from "../models/supportPosts";

/** How long a post may stay quiet (no message from its author) before the author is reminded. */
export const POST_REMINDER_DELAY_HOURS = 24;

/**
 * How long a post may stay quiet before it is closed automatically. Counted from
 * the same starting point as the reminder, so the author has
 * (AUTOCLOSE - REMINDER) hours to react to the reminder.
 */
export const POST_AUTOCLOSE_DELAY_HOURS = 48;

/**
 * Cancel + schedule are two separate DB calls. Two overlapping calls for the
 * same post (e.g. two quick messages from the author) could interleave as
 * cancel, cancel, schedule, schedule and leave two reminders. Running the
 * operations per post one after another prevents that.
 * (Single bot process, so an in-process queue is enough.)
 */
const postQueues = new Map<string, Promise<unknown>>();
function serializeByPost<T>(postId: string, fn: () => Promise<T>): Promise<T> {
  const prev = postQueues.get(postId) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  postQueues.set(postId, next);
  void next
    .catch(() => {})
    .finally(() => {
      if (postQueues.get(postId) === next) postQueues.delete(postId);
    });
  return next;
}

async function cancelByPost(postId: string) {
  // Reminder and auto-close are always scheduled and cancelled as a pair.
  await getAgenda().cancel({ name: "postAutoClose", data: { postId } });
  // IMPORTANT: Agenda v6's `cancel()` takes `RemoveJobsOptions` ({ name, data }).
  // Mongo-style dotted keys such as "data.postId" are silently ignored, which
  // turns the query into "name only" and deletes EVERY pending reminder.
  await getAgenda().cancel({ name: "postReminder", data: { postId } });
}

async function scheduleForPost(userId: string, postId: string) {
  const agenda = getAgenda();
  const now = dayjs();
  await agenda.schedule(
    now.add(POST_REMINDER_DELAY_HOURS, "hour").toDate(),
    "postReminder",
    { postId, userId },
  );
  await agenda.schedule(
    now.add(POST_AUTOCLOSE_DELAY_HOURS, "hour").toDate(),
    "postAutoClose",
    { postId, userId },
  );
}

/**
 * Schedules the auto-close of a post, POST_AUTOCLOSE_DELAY_HOURS from now.
 * Called by the reminder job after the reminder was sent. Replaces an existing
 * close job; any later reminder (re)schedule or removal cancels it.
 */
export async function schedulePostAutoCloseJob(postId: string, userId: string) {
  await serializeByPost(postId, async () => {
    await getAgenda().cancel({ name: "postAutoClose", data: { postId } });
    const when = dayjs().add(POST_AUTOCLOSE_DELAY_HOURS, "hour").toDate();
    await getAgenda().schedule(when, "postAutoClose", { postId, userId });
  });
}

/**
 * Resolves who a post's reminder is for. Posts started via /start-support-post
 * are owned by the bot, the real author is stored in the SupportPost document.
 */
export async function resolvePostAuthorId(
  postId: string,
  fallbackOwnerId: string | null,
): Promise<string | null> {
  const sp = await SupportPost.findOne({ postId }, { userId: 1 }).lean();
  return sp?.userId ?? fallbackOwnerId;
}

/**
 * Schedules the reminder (24h) and the auto-close (48h) of a post.
 * Does NOT remove an existing reminder - use {@link reschedulePostReminderJob}
 * unless you know none exists.
 * @param userId The user id of the thread creator
 * @param postId The thread id of the support post
 * @throws {AgendaNotInitializedError} If the agenda scheduler has not been initialized yet
 */
export async function addPostReminderJob(userId: string, postId: string) {
  await serializeByPost(postId, () => scheduleForPost(userId, postId));
}

/**
 * Removes the scheduled reminder job(s) of a post. Call this when a support thread is resolved or closed to prevent unnecessary reminders.
 * Matches on the post only: the stored userId is the post author, which is not
 * necessarily the user who ran the command.
 * @param postId The thread id of the support post
 * @throws {AgendaNotInitializedError} If the agenda scheduler has not been initialized yet
 */
export async function removePostReminderJob(postId: string) {
  await serializeByPost(postId, () => cancelByPost(postId));
}

/**
 * Cancels any existing reminder for the post and schedules a fresh one 24h out.
 * Also safe to use as an idempotent "add".
 * @param postId The thread id of the support post
 * @param userId The user id of the post author
 * @throws {AgendaNotInitializedError} If the agenda scheduler has not been initialized yet
 */
export async function reschedulePostReminderJob(
  postId: string,
  userId: string,
) {
  await serializeByPost(postId, async () => {
    await cancelByPost(postId);
    await scheduleForPost(userId, postId);
  });
}

/**
 * Lists the next 50 scheduled post reminder jobs.
 * @returns An array of job details including the scheduled time, postId, and userId for each reminder job.
 * @throws {AgendaNotInitializedError} If the agenda scheduler has not been initialized yet
 */
export async function listPostReminderJobs() {
  const agenda = getAgenda();
  const jobs = await agenda.queryJobs({
    name: "postReminder",
    // Completed/failed jobs have no nextRunAt and are not "scheduled"
    state: "scheduled",
    limit: 50,
    sort: { nextRunAt: "asc" },
  });
  return (jobs as JobsResult<any>).jobs.map((job) => ({
    nextRunAt: dayjs(job.nextRunAt).unix().toString(),
    postId: job.data?.postId,
    userId: job.data?.userId,
  }));
}
