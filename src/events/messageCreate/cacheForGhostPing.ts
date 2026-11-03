import { type Message, type PartialMessage } from "discord.js";
import config from "../../config.js";
import { ghostPingCache } from "../../caches/ghostPingCache.js";

export async function cacheForGhostPing(message: Message | PartialMessage) {
  if (message.partial || !message.inGuild() || message.author.bot) return;
  if (message.mentions.users.size === 0 && message.mentions.roles.size === 0)
    return;

  const excluded = config.ghostPingExclude;
  if (excluded.length > 0) {
    if (excluded.includes(message.channelId)) return;

    const parentId = message.channel.parentId;
    if (parentId) {
      if (excluded.includes(parentId)) return;

      if (message.channel.isThread()) {
        const categoryId = message.guild.channels.cache.get(parentId)?.parentId;
        if (categoryId && excluded.includes(categoryId)) return;
      }
    }
  }

  await ghostPingCache.set(`${message.channelId}:${message.id}`, {
    content: message.content ?? "",
    authorId: message.author.id,
    channelId: message.channelId,
    guildId: message.guildId,
    userMentions: [...message.mentions.users.keys()],
    roleMentions: [...message.mentions.roles.keys()],
  });
}
