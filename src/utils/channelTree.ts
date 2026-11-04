import type { GuildBasedChannel } from "discord.js";

export type ChannelTreeIds = {
  channelId: string;
  parentId: string | null;
  categoryId: string | null;
};

/** True if the channel, its parent or its category is in `list`. */
export function matchesChannelTree(
  ids: ChannelTreeIds,
  list: readonly string[],
): boolean {
  return [ids.channelId, ids.parentId, ids.categoryId].some(
    (id) => id !== null && list.includes(id),
  );
}

/**
 * For threads, `parentId` is the parent channel and the category is looked up
 * from the cache. For other channels `parentId` is already the category, so
 * `categoryId` stays null.
 */
export function getChannelTreeIds(channel: GuildBasedChannel): ChannelTreeIds {
  const parentId = channel.parentId;
  const categoryId =
    channel.isThread() && parentId
      ? (channel.guild.channels.cache.get(parentId)?.parentId ?? null)
      : null;
  return { channelId: channel.id, parentId, categoryId };
}
