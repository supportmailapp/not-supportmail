import type { Guild } from "discord.js";
import { missingCrosspostPerms } from "./logic";

/** Splits a permission flag name into words: "ManageMessages" -> "Manage Messages". */
export function permLabel(flag: string): string {
  return flag.replace(/([a-z])([A-Z])/g, "$1 $2");
}

/**
 * Readable labels of permissions the bot lacks in the channel.
 * Unresolvable channel or member counts as all missing.
 */
export async function missingPermLabels(
  guild: Guild | null,
  channelId: string,
): Promise<string[]> {
  const channel =
    guild?.channels.cache.get(channelId) ??
    (await guild?.channels.fetch(channelId).catch(() => null)) ??
    null;
  const me = guild?.members.me ?? null;
  const perms = channel && me ? channel.permissionsFor(me) : null;
  return missingCrosspostPerms(perms).map(permLabel);
}
