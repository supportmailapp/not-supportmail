import * as Sentry from "@sentry/bun";
import type { Message } from "discord.js";
import { getAutoPublishConfig } from "../../utils/autoPublish/store.js";
import { shouldPublish } from "../../utils/autoPublish/logic.js";

export async function autoPublish(message: Message) {
  const guildId = Bun.env.GUILD_ID;
  if (!guildId) return;

  const config = getAutoPublishConfig(message.channelId);
  if (!config) return;

  const publish = shouldPublish(
    {
      guildId: message.guildId,
      channelType: message.channel.type,
      messageType: message.type,
      crossposted: message.flags.has("Crossposted"),
      authorBot: message.author.bot,
      webhookId: message.webhookId,
      mentionedUserIds: [...message.mentions.users.keys()],
      mentionedRoleIds: [...message.mentions.roles.keys()],
      mentionsEveryone: message.mentions.everyone,
    },
    config,
    guildId,
  );
  if (!publish) return;

  try {
    await message.crosspost();
  } catch (err) {
    Sentry.captureException(err, {
      extra: { channelId: message.channelId, messageId: message.id },
    });
  }
}
