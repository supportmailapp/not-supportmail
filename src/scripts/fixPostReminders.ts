/**
 * One-shot maintenance script for the `postReminder` jobs.
 *
 * 1. Removes duplicate pending reminders (same postId) - keeps the latest.
 * 2. Removes pending reminders whose SupportPost no longer exists.
 * 3. Backfills a reminder for every SupportPost created in the last `--days`
 *   days (default 7) that has none, spread out over the next 24h so they don't
 *   all fire in the same minute.
 * 4. Every pending reminder (kept or backfilled) gets its `postAutoClose` job
 *   24h after the reminder (= 48h after the quiet period started), unless it
 *   already has one. Reminders and closes are scheduled as a pair at runtime.
 *
 * The age limit matters: `reminderHandler` skips locked and state-tagged posts,
 * but it does NOT skip archived ones (it re-opens them and pings the author).
 * Without the limit, every old abandoned post would be re-opened.
 *
 * Run: bun run --env-file=.env.production src/scripts/fixPostReminders.ts
 * Add `--dry` to only print what would change, `--days=N` to change the window.
 */
import mongoose from "mongoose";
import { Agenda } from "agenda";
import { MongoBackend } from "@agendajs/mongo-backend";
import { SupportPost } from "../models/supportPosts";

const DRY = process.argv.includes("--dry");
const daysArg = process.argv.find((a) => a.startsWith("--days="));
const DAYS = daysArg ? Number(daysArg.slice("--days=".length)) : 7;
if (!Number.isFinite(DAYS) || DAYS <= 0)
  throw new Error(`Invalid --days: ${daysArg}`);
const backfillSince = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000);

await mongoose.connect(process.env.MONGO_URI!);
const db = mongoose.connection.db!;
const jobs = db.collection("agendaJobs");

const pending = await jobs
  .find({ name: "postReminder", nextRunAt: { $ne: null } })
  .sort({ nextRunAt: -1 })
  .toArray();

const posts = await SupportPost.find(
  {},
  { postId: 1, userId: 1, createdAt: 1 },
).lean();
const postById = new Map(posts.map((p) => [p.postId, p.userId]));

const seen = new Set<string>();
const toDelete: any[] = [];

for (const job of pending) {
  const postId = job.data?.postId as string | undefined;
  if (!postId || !postById.has(postId) || seen.has(postId)) {
    toDelete.push(job._id);
    continue;
  }
  seen.add(postId);
}

const missing = posts.filter(
  (p) => !seen.has(p.postId) && p.createdAt >= backfillSince,
);

console.log(
  `pending=${pending.length} posts=${posts.length} delete=${toDelete.length} backfill=${missing.length} (created since ${backfillSince.toISOString()})`,
);

if (!DRY) {
  if (toDelete.length) {
    await jobs.deleteMany({ _id: { $in: toDelete } });
  }

  if (missing.length) {
    // Use Agenda itself so the job documents get the exact shape the runtime
    // expects - never hand-insert into agendaJobs.
    const agenda = new Agenda({ backend: new MongoBackend({ mongo: db }) });
    // The backend connects on construction; wait for it before scheduling.
    await agenda.ready;

    const DAY = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const step = (24 * 60 * 60 * 1000) / missing.length;
    for (const [i, p] of missing.entries()) {
      const at = now + step * (i + 1);
      const data = { postId: p.postId, userId: p.userId };
      await agenda.schedule(new Date(at), "postReminder", data);
      await agenda.schedule(new Date(at + DAY), "postAutoClose", data);
    }
  }

  // Pending reminders that survived step 1 but have no close yet
  const closes = await jobs
    .find({ name: "postAutoClose", nextRunAt: { $ne: null } })
    .toArray();
  const hasClose = new Set(closes.map((j) => j.data?.postId as string));
  const keptWithoutClose = pending.filter(
    (j) => !toDelete.includes(j._id) && !hasClose.has(j.data?.postId),
  );
  console.log(
    `close backfill for existing reminders=${keptWithoutClose.length}`,
  );
  if (keptWithoutClose.length) {
    const agenda = new Agenda({ backend: new MongoBackend({ mongo: db }) });
    await agenda.ready;
    for (const j of keptWithoutClose) {
      await agenda.schedule(
        new Date(new Date(j.nextRunAt).getTime() + 24 * 60 * 60 * 1000),
        "postAutoClose",
        { postId: j.data.postId, userId: j.data.userId },
      );
    }
  }
  console.log("done");
}

await mongoose.disconnect();
