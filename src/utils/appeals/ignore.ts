/** The forums from `APPEAL_FORUM_CHANNEL_IDS`, a comma-separated list. */
export function parseForumIds(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

/**
 * Whether an event happened in an appeal forum or one of its threads.
 *
 * What staff write there is a private journal, so no feature of this bot may cache, quote or answer
 * it. `args` are the arguments of any client event: a message, a reaction (its message), a thread or
 * an automod action. Events without a channel never match.
 */
export function isAppealForumEvent(
  args: unknown[],
  forumIds: readonly string[],
): boolean {
  const first = args[0] as any;
  const subject = first?.message ?? first;
  return [
    subject?.parentId,
    subject?.channelId,
    subject?.channel?.parentId,
  ].some((id) => typeof id === "string" && forumIds.includes(id));
}
