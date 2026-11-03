import * as Sentry from "@sentry/bun";
import type { ThreadChannel, ThreadEditOptions } from "discord.js";
import config from "../config.js";

/** Discord's hard limit on how many tags a single forum post can carry. */
export const MAX_APPLIED_TAGS = 5;

/**
 * Tags whose presence means the post has reached a state where the bot should
 * stop nudging its author (reminders, suggest-solve).
 *
 * Deliberately excludes `unresolved` - that one sits on *every* open post, so
 * treating it as a state tag would silence those features forum-wide.
 */
export const STATE_TAGS: string[] = [
  config.supportTags.solved,
  config.supportTags.dev,
  config.supportTags.wrongChannel,
  config.supportTags.replNeeded,
].filter(Boolean);

/**
 * States in which the post counts as closed out, so `unresolved` must not be
 * applied. `wrongChannel` is terminal because that subcommand also locks the post.
 */
export const TERMINAL_TAGS: string[] = [
  config.supportTags.solved,
  config.supportTags.wrongChannel,
].filter(Boolean);

export function hasTag(tags: string[], tagId: string): boolean {
  return tags.includes(tagId);
}

export function addTag(tags: string[], tagId: string): string[] {
  return tags.concat([tagId]);
}

export function removeTag(tags: string[], tagId: string): string[] {
  return tags.filter((tag) => tag !== tagId);
}

/** Whether any tag that halts the bot's follow-up behaviour is applied. */
export function hasStateTag(tags: string[]): boolean {
  return tags.some((tag) => STATE_TAGS.includes(tag));
}

export type TagChange = {
  add?: string[];
  remove?: string[];
};

/**
 * Works out the tag list a support post should end up with, enforcing the
 * `unresolved` invariant: present on every open post, absent on terminal ones.
 *
 * Pure - callers that want to write the result should use {@link applySupportTags}.
 *
 * @param threadId Only used to give the tag-limit report something to point at.
 */
export function resolveTags(
  current: string[],
  change: TagChange = {},
  threadId?: string,
): string[] {
  const { unresolved } = config.supportTags;
  const removed = new Set(change.remove?.filter(Boolean) ?? []);

  let next = [
    ...new Set(
      [...current, ...(change.add ?? [])].filter(
        (tag) => Boolean(tag) && !removed.has(tag),
      ),
    ),
  ];

  if (unresolved) {
    const isTerminal = next.some((tag) => TERMINAL_TAGS.includes(tag));
    if (isTerminal) {
      next = removeTag(next, unresolved);
    } else if (!hasTag(next, unresolved)) {
      next.push(unresolved);
    }
  }

  // Dropping a tag the author picked to make room would be worse than going
  // without ours, so `unresolved` is the one that yields.
  if (
    next.length > MAX_APPLIED_TAGS &&
    unresolved &&
    hasTag(next, unresolved)
  ) {
    next = removeTag(next, unresolved);
    Sentry.captureMessage(
      "Cannot apply unresolved tag: support post is at the tag limit",
      { extra: { threadId, tags: next } },
    );
  }

  return next.slice(0, MAX_APPLIED_TAGS);
}

function sameTags(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((tag) => b.includes(tag));
}

/**
 * Applies a tag change to a support post, keeping the `unresolved` invariant
 * intact. Every tag write on a support post should go through here.
 *
 * Skips the API call entirely when nothing would change.
 *
 * @param editOptions Merged into the same edit request, so callers needing
 * `locked` or `autoArchiveDuration` don't have to issue a second one.
 */
export async function applySupportTags(
  thread: ThreadChannel,
  change: TagChange = {},
  editOptions?: Omit<ThreadEditOptions, "appliedTags">,
): Promise<void> {
  const current = thread.appliedTags || [];
  const next = resolveTags(current, change, thread.id);

  if (sameTags(current, next) && !editOptions) return;

  await thread.edit({ ...editOptions, appliedTags: next });
}
