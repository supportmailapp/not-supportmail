# Supportmail Helper — Feature Overview

This document lists the bot's features grouped by area with a short description for each.

**Commands**

- **`/admin send`**: (admin-only) send configured admin messages (placeholder `adminSend` utility).
- **`/admin next-reminders`**: (admin-only) list the next scheduled post reminder jobs.
- **`/config auto-publish`**: (Manage Server) open an ephemeral menu to edit the auto-publish config of an announcement channel (enabled, notes, trigger users/roles, publish `@everyone`/`@here` messages regardless of triggers).
- **`/bugs add|remove`**: Increment/decrement a user's reported-bugs counter; awards/removes the Bug Hunter role at a threshold. Developers only.
- **`/bugs leaderboard-channel`**: Post the bug leaderboard into the current channel; it auto-updates from then on. Developers only.
- **`/bugs-leaderboard`**: Show the bug leaderboard (ephemeral, paginated, optional start `page`).
- **`/deep-clone-channel`**: Deeply clone a channel (text, voice, forum, category, etc.) preserving settings and tags.
- **`/generate-invite`**: Create server invites with options for channel, max uses, max age, temporary membership, and uniqueness.
- **`/ping`**: Shows API ping, roundtrip latency and uptime; updates ping cache.
- **`/stats user`**: Displays stored user statistics (bugs reported, etc.).
- **`/notice`**: (Manage Guild only) Manage a server-wide active notice — `create` (modal input), `edit` (modal pre-filled with current message), and `resolve` (marks inactive and notifies all tracked threads with a randomised resolution message and optional comment).
- **`/suggestion`**: Manage suggestion forum threads — set statuses (noted/accepted/rejected/implemented/duplicate) and optionally lock threads.
- **`/question`**: Manage support forum posts — `solve`, `unsolve`, mark for `dev` review, `unreview`, `repl-needed`, `wrong-channel` (optionally point to the correct channel / open a ticket) and `suggest-solve` (gently prompt the author to mark the post as solved).
  - All tag writes go through `applySupportTags` (`utils/supportTags.ts`), which keeps the bot-managed **Unresolved** tag in sync: `solve` and `wrong-channel` clear it, `unsolve` restores it, `dev` and `repl-needed` leave it in place.
- **`/suggest-solve-setting`**: Toggle whether the bot automatically suggests marking posts as solved.
- **`/vote`**: Show the vote message (text and link buttons) from the vote config (`vote.yaml`).
- **`/vote-notification`**: Toggle whether the user receives DMs when vote roles are lost.
- **"Start Support Post"** (message context menu): Create a support forum post from a message, with tag selection.

**Components**

- **`appeal`**: The buttons and overflow menus of the ban appeals app: `appeal/reply`, `appeal/approve`, `appeal/decline` and `appeal/retry` in the staff forum, `appeal/user-reply` in DMs. Opens a popup and forwards the input, signed, to `APPEALS_URL`, which decides everything. An optional Journal note is only posted in the thread, never forwarded. On any failure the user gets the typed text back. The `appeal/user-reply` popup and its errors use the user's Discord language (en, de, fr, es, pt, ru, ja, zh, hi; otherwise English); staff texts are English.
- **`autoPublish`**: Buttons, selects and modals of the `/config auto-publish` menu (persist the channel config to DB).
- **`bugs`**: `bugs/next`, `bugs/back` and `bugs/set` (page modal) for the paginated bug leaderboard; only the user who opened it can use them.
- **`prettyJson`**: The *Show formatted JSON* button on JSON auto-format replies. Replies ephemerally with the stored JSON, or an "expired" message once it is gone.
- **`notice`**: Handles the `notice/notify` button (toggle per-user notification in a thread) and `notice/create` / `notice/edit` modal submissions (persist notice to DB).

**Event-driven automation**

None of these react to anything in the appeal forums (`APPEAL_FORUM_CHANNEL_IDS`).

- **Auto-moderation: `noPings`**: Intercepts Automod pings (rules `NO_PINGS_AUTOMOD_RULE_ID` and `NO_PINGS_DEV_AUTOMOD_RULE_ID`) and sends a friendly warning/reply instead of allowing direct pings to developers/users.
- **Audit log: `joinRoleViewer`**: Tracks role-apply audit entries to coordinate join-role application logic and prevent duplicate application.
- **Guild member update: `joinRoles`**: Applies configured join roles after member onboarding (handles bots vs humans and caches interactions with the audit-log handler).
- **Guild member update: `looseVoteRole`**: Detects lost vote-roles and DMs users with buttons to re-vote; respects user DM preferences stored in DB. Watched bots, roles, DM text and footer come from the vote config (`vote.yaml`); only bots with a `roleId` are watched.
- **Message create: `autoPublish`**: Crossposts messages in configured announcement channels when allowed by the channel's DB-stored config (enabled, optional trigger users/roles, optional `@everyone` publishing). Configured via `/config auto-publish` (Manage Server).
- **Message create: `jsonFormat`**: In `jsonFormatChannels` (channel, parent or category IDs in `config.json`), raw JSON pasted as text gets a reply (no ping) with a *Show formatted JSON* button. The button shows the repaired, indented JSON as a code block, or as `formatted.json` when too long or when it contains code fences. Stored encrypted (`DB_ENCRYPTION_KEY`, AES-256-GCM), deleted after 30 days. Stays off without the key.
- **Message create: `autoThreads`**: Auto-create threads in configured channels using a naming schema with variables (username, date, time, etc.).
- **Message create: `cacheForGhostPing`**: Caches message content and mention IDs (users + roles) for ghost ping detection. Entry keyed `channelId:messageId`, TTL 3 days.
- **Message delete: `antiGhostPing`**: Fires alert when a message with cached mentions is deleted. Shows deleted content with `🗑️` header.
- **Message update: `antiGhostPing`**: Fires alert when an edit removes one or more mentions that were present at send time. Shows pre-edit content with `✏️` header. Re-caches remaining original mentions so a follow-up delete or further edit still triggers. Mentions added via edit are never tracked (they send no notification).
- **Message create: `rescheduleReminder`**: A message from the post author in a support post restarts the quiet-period timer: the pending reminder and auto-close jobs are cancelled and scheduled anew.
- **Message create: `suggestSolve`**: Suggests marking support posts as solved when message is from thread author, in support forum, unsolved, user has setting not disabled and message contains a certain trigger (e.g., "thanks", "solved", "fixed", etc.).
- **Message reaction add: `autoFlagRemove`**: Automatically removes country-flag (and some other) emoji reactions in configured channels or for configured users.
- **Thread create: `supportPostCreate`**: Auto-joins new support threads, applies the **Unresolved** tag (`TAG_UNRESOLVED`, a moderated forum tag users cannot set themselves), updates DB username, pins the starter message, schedules the post's reminder (24h) and auto-close (48h) jobs, and if a notice is active sends an orange-accented notice card with a "Notify me!" button so thread members can opt in to a resolution ping.

**Scheduled jobs (Agenda.js, `scheduler/`)**

- **`voteReminder`** (`jobs/daily.ts`): Daily at 08:00 UTC, sends the vote message (built from `vote.yaml`) to the bot commands channel.
- **`postReminder`** (`jobs/reminder.ts`): 24h after a support post goes quiet (no message from its author), pings the author with "is your issue resolved?". Skips locked and state-tagged posts. Retries with exponential backoff.
- **`postAutoClose`** (`jobs/autoClose.ts`): 48h after the quiet period started (24h after the reminder), closes the post like `/question solve`: applies the solved tag, posts a status message, sets 1h auto-archive. Skips gone, locked and state-tagged posts. Retries with exponential backoff.
- Reminder and auto-close are always scheduled and cancelled as a pair (`utils/agendaHelper.ts`).
- **Maintenance script** `scripts/fixPostReminders.ts`: removes duplicate/orphaned reminders, backfills missing reminders and auto-close jobs (`--dry`, `--days=N`).

**Database models**

- **`AutoPublishConfig` (`models/autoPublishConfig.ts`)**: Per-announcement-channel auto-publish config — enabled flag, notes, trigger users/roles, `publishOnEveryone`.
- **`BugLeaderboardMessage` (`models/bugLeaderboardMessage.ts`)**: Channel and message ID of the auto-updating bug leaderboard per guild.
- **`Notice` (`models/notice.ts`)**: Stores active notices — message text, active flag, optional resolution comment, and a `notifyThreads` map of thread ID → user IDs subscribed for resolution pings.
- **`SupportPost` (`models/supportPosts.ts`)**: Support post metadata (owner, state) used for permission checks and the post lifecycle.
- **`User` (`models/user.ts`)**: Stores per-user stats (e.g., `bugsReported`), display name and DM preferences (`voteLooseDM`).

**Caches (`caches/`)**

- **`redisCache`**: `RedisCache<T>`, typed key/value cache with namespace + TTL; in-process `@cacheable/node-cache` in dev, Valkey (Bun Redis client) in prod.
- **`ghostPingCache`**: Message content and mention IDs for anti ghost ping, keyed `channelId:messageId`.
- **`pingCache`**: Tracks last ping/interaction times per guild/channel.
- **`joinRoles` cache**: Short-lived cache to coordinate join-role handling between audit-log and member-update handlers.
- **`postOwnershipCache`**: Caches support post owner IDs for ownership checks.
- **`suggestSolveCache`**: Caches users' suggest-solve setting.

**Utilities & helpers**

- **`utils/main.ts`**: Collection of helpers which are used widely across the codebase.
- **`utils/autoPublish/`**: Auto-publish decision logic, config store and menu rendering (unit-tested with `bun test`).
- **`utils/supportTags.ts`**: Single owner of support-forum tag logic — `STATE_TAGS` / `TERMINAL_TAGS`, `hasStateTag`, the pure `resolveTags` (enforces the Unresolved invariant, dedupes, respects Discord's 5-tag cap) and `applySupportTags`, which writes the result.
- **`utils/voteConfig.ts`**: Loads the vote config from `vote.yaml` (falls back to `example.vote.yaml` if missing or invalid; re-read on change, no restart). Builds the vote message and link buttons, lists role-watched bots, fills `{placeholder}` templates.
- **`utils/agendaHelper.ts`**: Schedule/cancel/reschedule helpers for the post reminder and auto-close jobs; delay constants `POST_REMINDER_DELAY_HOURS` and `POST_AUTOCLOSE_DELAY_HOURS`.
- **`utils/duration.ts`**: Duration formatting via `Temporal.Duration#toLocaleString` (replaces `humanize-duration`).
- **`utils/commandHelper.ts`**: Command registration helpers. Registers every command for servers only.
- **`utils/appeals/`**: Signed client for the appeals app, popups and texts of the appeal buttons, and the check that keeps event listeners out of the appeal forums.
- **`utils/enums.ts`**: Common message-flag constants used across replies.
- **`utils/instrument.js`**: Sentry initialization and instrumentation for error tracking (preloaded at startup).
- **`commands/utils/adminSend.ts`**: Admin helper placeholder used by `/admin send`.

# Feature Summary

Short, feature-only overview of what the bot does.

- Support forum automation: auto-tagging (incl. the bot-managed Unresolved tag), mark solved/unsolved, developer review flags, wrong-channel handling, starter-message pinning and solve suggestions.
- Auto threads & publishing: create threads from messages using templates and crosspost allowed messages to announcement channels (configured per channel in-bot).
- Active notices: staff post a server-wide notice that is shown in every new support thread; users can subscribe for a resolution ping; resolving the notice bulk-notifies all subscribed threads.
- Suggestions & moderation: set suggestion statuses, lock duplicates, remove certain emoji reactions automatically, alert on ghost pings, and reply to automod pings with friendly guidance.
- User tracking & recognition: track bug reports and simple user stats; award/remove bug-hunter role at thresholds; auto-updating bug leaderboard.
- Support post follow-up: remind the author after 24h of silence, auto-close the post after 48h if they do not react.
- Voting flow: publish a configurable vote message (`vote.yaml`) daily and via `/vote`, notify users when vote roles expire, and allow opting in/out of DM notifications.
- JSON auto-format: raw JSON pasted in configured channels gets a button that shows it repaired and indented; stored encrypted for 30 days.
- Utilities for staff: generate invites, deep-clone channels, and small admin helpers.
- Configurable: behavior is driven by `config.json`, `vote.yaml` (vote message, DM text, vote bots), the DB-stored auto-publish config and environment variables (channels, roles, tags, automod rule ids, etc.).
