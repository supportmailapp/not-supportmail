import { type Message, type PartialMessage } from "discord.js";
import config from "../../config.js";
import { ghostPingCache } from "../../caches/ghostPingCache.js";
import { getChannelTreeIds, matchesChannelTree } from "../../utils/channelTree.js";

export async function cacheForGhostPing(message: Message | PartialMessage) {
  if (message.partial || !message.inGuild() || message.author.bot) return;
  if (message.mentions.users.size === 0 && message.mentions.roles.size === 0)
    return;

  if (matchesChannelTree(getChannelTreeIds(message.channel), config.ghostPingExclude))
    return;

  await ghostPingCache.set(`${message.channelId}:${message.id}`, {
    content: message.content ?? "",
    authorId: message.author.id,
    channelId: message.channelId,
    guildId: message.guildId,
    userMentions: [...message.mentions.users.keys()],
    roleMentions: [...message.mentions.roles.keys()],
  });
}
