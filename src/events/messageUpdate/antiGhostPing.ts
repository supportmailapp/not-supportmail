import {
  type Message,
  type PartialMessage,
  Colors,
  SeparatorBuilder,
  ContainerBuilder,
} from "discord.js";
import config from "../../config.js";
import { ghostPingCache } from "../../caches/ghostPingCache.js";
import { SimpleText } from "../../utils/main.js";
import { ComponentsV2Flags } from "../../utils/enums.js";

export async function antiGhostPing(
  // oldMessage is frequently partial (Discord doesn't guarantee full message in cache),
  // so we rely on our own cache for pre-edit content and mention lists instead.
  _oldMessage: Message | PartialMessage,
  newMessage: Message | PartialMessage,
) {
  if (newMessage.partial || !newMessage.inGuild() || newMessage.author.bot)
    return;

  const cacheKey = `${newMessage.channelId}:${newMessage.id}`;
  // get() not take() — only consume the entry if mentions were actually removed.
  const data = await ghostPingCache.get(cacheKey);
  if (!data) return;

  // ?? [] guards against cache entries written before these fields existed.
  const cachedUsers = new Set(data.userMentions ?? []);
  const cachedRoles = new Set(data.roleMentions ?? []);

  const newUsers = new Set(newMessage.mentions.users.keys());
  const newRoles = new Set(newMessage.mentions.roles.keys());

  const removedUsers = [...cachedUsers].filter((id) => !newUsers.has(id));
  const removedRoles = [...cachedRoles].filter((id) => !newRoles.has(id));

  // Edits that only add mentions (no prior ping, no notification) are not ghost pings.
  if (removedUsers.length === 0 && removedRoles.length === 0) return;

  // Consume the entry now that we know an alert will fire.
  await ghostPingCache.take(cacheKey);

  const channel = newMessage.client.channels.cache.get(data.channelId);
  if (!channel?.isSendable()) return;

  const excluded = config.ghostPingExclude;
  if (excluded.length > 0) {
    if (excluded.includes(newMessage.channelId)) return;

    const parentId = newMessage.channel.parentId;
    if (parentId) {
      if (excluded.includes(parentId)) return;

      if (newMessage.channel.isThread()) {
        const categoryId =
          newMessage.guild.channels.cache.get(parentId)?.parentId;
        if (categoryId && excluded.includes(categoryId)) return;
      }
    }
  }

  await channel.send({
    flags: ComponentsV2Flags,
    allowedMentions: { users: [data.authorId] },
    components: [
      new ContainerBuilder()
        .setAccentColor(Colors.Red)
        .addTextDisplayComponents(
          SimpleText(`### ✏️ Ghost ping by <@${data.authorId}>:`),
        )
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(
          // Show pre-edit content so the removed mentions are visible in the alert.
          SimpleText(data.content || "*no text content*"),
        ),
    ],
  });

  // Intersect with the original cached set — mentions added via edit never sent a
  // notification, so removing them later is not a ghost ping.
  const remainingUsers = [...cachedUsers].filter((id) => newUsers.has(id));
  const remainingRoles = [...cachedRoles].filter((id) => newRoles.has(id));

  // If any originally-pinged users/roles are still mentioned, re-cache so a future
  // delete or further edit (removing more mentions) also triggers an alert.
  if (remainingUsers.length > 0 || remainingRoles.length > 0) {
    await ghostPingCache.set(cacheKey, {
      content: newMessage.content ?? "",
      authorId: data.authorId,
      channelId: data.channelId,
      guildId: data.guildId,
      userMentions: remainingUsers,
      roleMentions: remainingRoles,
    });
  }
}
