import type { Job } from "agenda";
import { client } from "../../client";
import * as Sentry from "@sentry/bun";
import {
  ChannelType,
  ContainerBuilder,
  DiscordAPIError,
  Routes,
  subtext,
  type APIMessageTopLevelComponent,
} from "discord.js";
import { ComponentsV2Flags } from "../../utils/enums";
import { SimpleText } from "../../utils/main";
import { hasStateTag } from "../../utils/supportTags";

const reminderMessages = [
  "Hey <@{userId}>, is your issue resolved?",
  "Just checking in, <@{userId}>! Has your issue been resolved?",
  "Hi <@{userId}>, is your issue resolved?",
];

function getRandomReminderMessage(userId: string) {
  const randomIndex = Math.floor(Math.random() * reminderMessages.length);
  return reminderMessages[randomIndex]!.replace("{userId}", userId);
}

/**
 * Discord error codes that mean the post is gone for good - nothing to retry.
 * 10003 Unknown Channel, 10008 Unknown Message, 50001 Missing Access (bot lost
 * access), 50083 Thread is archived (and cannot be reopened).
 */
const PERMANENT_ERROR_CODES = new Set([10003, 10008, 50001, 50083]);

function isPermanent(error: unknown) {
  return (
    error instanceof DiscordAPIError &&
    PERMANENT_ERROR_CODES.has(Number(error.code))
  );
}

/**
 * Sends the "is your issue resolved?" nudge to the post author.
 *
 * Skips (job completes, no retry) when the post is gone, locked, or already in a
 * state that halts nudges (solved / dev / wrong-channel / repl-needed).
 * Archived posts are NOT skipped: a post whose author never answered is exactly
 * the kind that auto-archives before the reminder is due, and posting into it
 * re-opens it. Any other error is rethrown so Agenda retries with backoff
 * (see the `postReminder` definition in agenda.ts) instead of losing the reminder.
 */
export async function reminderHandler(
  job: Job<{ postId: string; userId: string }>,
) {
  const { postId, userId } = job.attrs.data;
  console.log(
    `Reminder job executed for post ID: ${postId}, user ID: ${userId}`,
  );

  // Safety net: the scheduler only starts once the client is ready, but a
  // dropped gateway connection must retry later rather than skip.
  if (!client.isReady()) {
    throw new Error("Discord client is not ready yet");
  }

  let post;
  try {
    post = await client.channels.fetch(postId);
  } catch (error) {
    if (isPermanent(error)) return; // thread was deleted
    throw error;
  }

  if (
    !post ||
    post.type !== ChannelType.PublicThread ||
    post.locked ||
    // A state tag means the post already went somewhere - no need to nudge.
    // "unresolved" is excluded from that set, since every open post carries it.
    hasStateTag(post.appliedTags)
  ) {
    return;
  }

  const cmdId = client.application?.commands.cache.find(
    (cmd) => cmd.name === "question",
  )?.id;
  const secondLine = cmdId
    ? subtext(`Use </question solve:${cmdId}> to mark this post as solved.`)
    : subtext("Use `/question solve` to mark this post as solved.");

  try {
    await client.rest.post(Routes.channelMessages(postId), {
      body: {
        flags: ComponentsV2Flags,
        components: [
          new ContainerBuilder()
            .addTextDisplayComponents(
              SimpleText(getRandomReminderMessage(userId) + "\n" + secondLine),
            )
            .toJSON(),
        ] satisfies APIMessageTopLevelComponent[],
        // Only the post author may be pinged by the reminder
        allowed_mentions: { users: [userId] },
      },
    });
  } catch (error) {
    if (isPermanent(error)) return;
    Sentry.captureException(error);
    throw error; // let Agenda retry
  }
}
