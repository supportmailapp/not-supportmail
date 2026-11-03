import type { Job } from "agenda";
import * as Sentry from "@sentry/bun";
import {
  ChannelType,
  Colors,
  ContainerBuilder,
  DiscordAPIError,
  ThreadAutoArchiveDuration,
} from "discord.js";
import { client } from "../../client";
import config from "../../config";
import { ComponentsV2Flags } from "../../utils/enums";
import { applySupportTags, hasStateTag } from "../../utils/supportTags";

/** Same "post is gone for good" codes as the reminder job. */
const PERMANENT_ERROR_CODES = new Set([10003, 10008, 50001, 50083]);

function isPermanent(error: unknown) {
  return (
    error instanceof DiscordAPIError &&
    PERMANENT_ERROR_CODES.has(Number(error.code))
  );
}

/**
 * Closes a post whose author did not react to the reminder: the same flow as
 * `/question solve` (solved tag, status message, 1h auto-archive).
 *
 * Skips when the post is gone, locked or already in a state that halts nudges.
 * Any other error is rethrown so Agenda retries with backoff.
 */
export async function autoCloseHandler(
  job: Job<{ postId: string; userId: string }>,
) {
  const { postId, userId } = job.attrs.data;
  console.log(`Auto-close job executed for post ID: ${postId}`);

  if (!client.isReady()) {
    throw new Error("Discord client is not ready yet");
  }

  try {
    const post = await client.channels.fetch(postId);
    if (
      !post ||
      post.type !== ChannelType.PublicThread ||
      post.locked ||
      hasStateTag(post.appliedTags)
    ) {
      return;
    }

    await applySupportTags(
      post,
      { add: [config.supportTags.solved] },
      { autoArchiveDuration: ThreadAutoArchiveDuration.OneHour },
    );
    await post.send({
      flags: ComponentsV2Flags,
      components: [
        new ContainerBuilder()
          .setAccentColor(Colors.Green)
          .addTextDisplayComponents((t) =>
            t.setContent(
              `### ✅ The post has been closed automatically.\n<@${userId}> did not respond to the reminder within 24 hours.\n-# Use \`/question unsolve\` if your issue is not resolved.`,
            ),
          ),
      ],
      allowedMentions: { parse: [] },
    });
  } catch (error) {
    if (isPermanent(error)) return;
    Sentry.captureException(error);
    throw error;
  }
}
