import { ChannelType, type Message } from "discord.js";
import * as Sentry from "@sentry/bun";
import { reschedulePostReminderJob } from "../../utils/agendaHelper";
import { SupportPost } from "../../models/supportPosts";
import { hasStateTag } from "../../utils/supportTags";

/**
 * Pushes the post reminder back to 24h after the author's latest message.
 * (The first reminder is scheduled by the threadCreate handler.)
 */
export async function rescheduleReminder(msg: Message) {
  if (
    !msg.inGuild() ||
    msg.author?.bot ||
    msg.channel.parentId !== process.env.CHANNEL_SUPPORT_FORUM ||
    msg.channel.type !== ChannelType.PublicThread ||
    // The starter message shares the thread's id; threadCreate handles it.
    msg.id === msg.channel.id ||
    // Solved / dev / wrong-channel / repl-needed: reminders are halted. They are
    // re-created when the post leaves that state (unsolve / unreview).
    hasStateTag(msg.channel.appliedTags)
  ) {
    return;
  }

  try {
    let sp = await SupportPost.findOne({ postId: msg.channel.id });
    if (!sp) {
      // Post unknown to the DB (e.g. the bot was offline when it was created).
      // Adopt it if the author wrote it themselves.
      if (msg.channel.ownerId !== msg.author.id) return;
      sp = await SupportPost.findOneAndUpdate(
        { postId: msg.channel.id },
        { $setOnInsert: { postId: msg.channel.id, userId: msg.author.id } },
        { upsert: true, new: true },
      );
    }

    // Only the post author's activity pushes the reminder back - the reminder
    // asks *them* whether their issue is resolved, so helpers replying must not
    // reset the timer.
    if (!sp || msg.author.id !== sp.userId) {
      return;
    }

    await reschedulePostReminderJob(sp.postId, sp.userId);
  } catch (error) {
    Sentry.captureException(error, {
      extra: { context: "rescheduleReminder", postId: msg.channel.id },
    });
  }
}
