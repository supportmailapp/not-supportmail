import {
  type AnyThreadChannel,
  ChannelType,
  Colors,
  ContainerBuilder,
} from "discord.js";
import { Notice } from "../../models/notice.js";
import { SupportPost } from "../../models/supportPosts.js";
import * as Sentry from "@sentry/bun";
import { SimpleText, updateDBUsername } from "../../utils/main.js";
import { ComponentsV2Flags } from "../../utils/enums.js";
import { reschedulePostReminderJob } from "../../utils/agendaHelper.js";
import { applySupportTags } from "../../utils/supportTags.js";

export async function supportPostCreate(thread: AnyThreadChannel) {
  if (
    thread.type != ChannelType.PublicThread ||
    Bun.env.CHANNEL_SUPPORT_FORUM != thread.parentId
  ) {
    return;
  }

  const isBotOwned = thread.ownerId === thread.client.user.id;

  // Register the post and schedule its reminder FIRST. Everything below is
  // cosmetic (join, tag, pin, ...) and may throw; a post must never end up
  // without a reminder because of that - e.g. when the author never writes
  // anything after the starter message, this is the only place that schedules it.
  // Posts created by the bot (/start-support-post) are skipped: the command
  // stores the real author and schedules the reminder itself.
  if (!isBotOwned) {
    try {
      // Filter on postId only (unique) - a filter including userId would try to
      // insert a duplicate and throw when the document already exists.
      await SupportPost.updateOne(
        { postId: thread.id },
        { $setOnInsert: { postId: thread.id, userId: thread.ownerId } },
        { upsert: true },
      );
      // Reschedule (not add), so a duplicate event can never leave two reminders.
      await reschedulePostReminderJob(thread.id, thread.ownerId);
    } catch (error) {
      Sentry.captureException(error, {
        extra: {
          context: "supportPostCreate: schedule reminder",
          postId: thread.id,
        },
      });
    }
  }

  await thread.join().catch((e) => Sentry.captureException(e));

  // Marks the post as unresolved. Users can't apply this tag themselves - it is
  // a moderated forum tag - so this is the only place open posts get it.
  await applySupportTags(thread).catch((e) => Sentry.captureException(e));

  const owner = await thread.guild.members
    .fetch(thread.ownerId)
    .catch(() => null);

  if (owner) {
    await updateDBUsername(
      {
        id: owner.id,
        username: owner.user.username,
        displayName: owner.displayName || owner.user.displayName,
      },
      true,
    ).catch((e) => Sentry.captureException(e));
  }

  // Pin the starter message (has the same ID as the thread)
  await thread.messages.pin(thread.id).catch((e) => Sentry.captureException(e));

  const activeNotice = await Notice.findOne({ isActive: true });
  if (activeNotice) {
    // const btnRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    //   new ButtonBuilder()
    //     .setCustomId("notice/notify")
    //     .setLabel("Notify me when resolved")
    //     .setStyle(ButtonStyle.Primary),
    // );

    await thread.send({
      flags: ComponentsV2Flags,
      components: [
        new ContainerBuilder()
          .setAccentColor(Colors.Orange)
          .addTextDisplayComponents(
            SimpleText("### ⚠️ Active Notice"),
            SimpleText(activeNotice.message),
          )
          .addSeparatorComponents((s) => s)
          .addSectionComponents((sec) =>
            sec
              .addTextDisplayComponents(
                SimpleText(
                  "Click the button to be notified in this post when this is resolved.",
                ),
              )
              .setButtonAccessory((b) =>
                b
                  .setCustomId("notice/notify")
                  .setLabel("Notify me!")
                  .setEmoji({ name: "🔔" })
                  .setStyle(1),
              ),
          ),
      ],
    });
  }
}
