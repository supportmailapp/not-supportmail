import * as Sentry from "@sentry/bun";
import type { Message } from "discord.js";
import config from "../../config.js";
import { PrettyJson } from "../../models/prettyJson.js";
import { getChannelTreeIds, matchesChannelTree } from "../../utils/channelTree.js";
import { getDbEncryptionKey } from "../../utils/crypto.js";
import { extractFormattedJson } from "../../utils/jsonFormat/logic.js";
import { buildPrettyJsonReply } from "../../utils/jsonFormat/messages.js";

if (config.jsonFormatChannels.length > 0 && !getDbEncryptionKey()) {
  console.warn(
    "[jsonFormat] DB_ENCRYPTION_KEY missing or invalid, JSON auto-format disabled",
  );
}

export async function jsonFormat(message: Message) {
  if (!message.inGuild()) return;
  if (message.author.bot) return;
  if (message.guildId !== Bun.env.GUILD_ID) return;
  if (config.jsonFormatChannels.length === 0) return;
  if (!getDbEncryptionKey()) return;
  if (!matchesChannelTree(getChannelTreeIds(message.channel), config.jsonFormatChannels)) return;

  try {
    const json = extractFormattedJson(message.content);
    if (json === null) return;
    const doc = await PrettyJson.create({ json });
    await message.reply(buildPrettyJsonReply(doc._id.toHexString()));
  } catch (err) {
    console.error("[jsonFormat] failed to send formatted JSON reply:", err);
    Sentry.captureException(err, {
      extra: { channelId: message.channelId, messageId: message.id },
    });
  }
}
