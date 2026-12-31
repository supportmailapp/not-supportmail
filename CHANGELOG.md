# Changelog

All notable changes to SupportMail Helper are tracked here by hand.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow [Semantic Versioning](https://semver.org/) and only exist as git tags and GitHub releases (`package.json` carries no version).

## [Unreleased]

### Breaking

- New env vars `APPEALS_URL`, `APPEALS_SIGNING_KEY` and `APPEAL_FORUM_CHANNEL_IDS` for ban appeals. Without the first two, the appeal buttons answer with an error. Without the third, the bot's message features also read the appeal forums.
- Run `bun run register-prod` **before** enabling user install for the app. Otherwise everyone who installs it gets all commands.

### Added

- Ban appeals: the _Reply_, _Approve_, _Decline_ and _Retry_ buttons in the staff forum and the _Reply_ button in DMs. Every message of the conversation in the thread also has a menu with _Approve_ and _Decline_. Both can also post a Journal note in the thread. If something fails, you get your text back.
- The appellant's _Reply_ popup, and the errors the bot shows them, use their Discord language (English, German, French, Spanish, Portuguese, Russian, Japanese, Chinese, Hindi; otherwise English). Staff texts stay English.

### Changed

- Commands are registered for servers only, not for user installs.
- Ghost ping alerts, JSON formatting, auto-publish, auto-threads, flag removal, support post handling and the no-pings reply skip the appeal forums.

## [4.1.0] - 2026-11-04

### Breaking

- New env var `DB_ENCRYPTION_KEY` (64 hex chars, `openssl rand -hex 32`). Without it JSON auto-format stays off.

### Added

- JSON auto-format: in `jsonFormatChannels` (channel, parent or category IDs in `config.json`), raw JSON pasted as text gets a reply with a _Show formatted JSON_ button. The button shows the repaired, indented JSON as a code block, or as `formatted.json` when too long or when it contains code fences. Stored encrypted, deleted after 30 days.

### Fixed

- `/config auto-publish`: _Discard_ now removes the menu instead of leaving a "Discarded." message.

## [4.0.0] - 2026-11-03

First public release. Covers everything since `v1.14.3`, including the 2.x and 3.x versions that were only ever bumped in `package.json` and never tagged.

### Breaking

- Runtime and package manager switched from Node/pnpm to Bun (`bun install`, `bun dev`, `bun run build`).
- Production runs under systemd (`sm-helper.service`, own user `helper`) instead of PM2. See `Makefile` (`install`, `migrate`, `status`, `logs`, `uninstall`) and `scripts/deploy.sh`.
- Auto-publish config moved from `config.json` into MongoDB (collection `autoPublishConfigs`). The `autoPublish` key in `config.json` is gone: set up each announcement channel again with `/config auto-publish`.
- New `vote.yaml` (template `example.vote.yaml`) holds the vote message, role-lost DM text and vote bots.
- New env var `TAG_UNRESOLVED` (must be a moderated forum tag). `replyNeeded` was renamed to `replNeeded`; unused bot tag env vars were removed.
- Removed: feature requests, incidents and the BetterStack integration, `/mark-for-review`, the "helped with support" component, the vote sync cron, priority tags and the temporary voice channel system.

### Added

- `/config auto-publish`: per-channel menu (enabled, notes, trigger users/roles, toggle for publishing `@everyone` messages). Warns when the bot lacks Manage Messages, Send or View in the channel.
- Support post lifecycle: bot-managed **Unresolved** tag on every open post, 24h reminder and 48h auto-close (like `/question solve`) scheduled with Agenda.js. A message from the post author restarts both.
- `src/scripts/fixPostReminders.ts` to repair and backfill reminder and auto-close jobs (`--dry`, `--days=N`).
- `/question` subcommands `suggest-solve`, `unreview`, `repl-needed` and `wrong-channel`.
- Automatic solve suggestion when the post author writes "thanks", "solved", "fixed" and similar, plus `/suggest-solve-setting` to opt out.
- "Start Support Post" message context menu to create a support thread from a message, with tag selection.
- `/notice create|edit|resolve`: server-wide notice shown in new support posts, with a "Notify me!" button that pings subscribers on resolution.
- `/bugs-leaderboard` with pagination.
- `/admin next-reminders` to list scheduled post reminders.
- `/suggestion` status management (noted, accepted, rejected, implemented, duplicate) with optional thread lock.
- `/vote` and the daily vote reminder, plus `/vote-notification` and DMs when a vote role is lost.
- Anti ghost ping alerts on message delete and on edits that remove mentions (`ghostPingExclude` in `config.json`).
- No-pings automod handling with developer mention customization.
- Join roles applied after member onboarding.
- `/deep-clone-channel` to clone channels with their settings and tags.
- Valkey cache in production (in-process cache in dev).
- Sentry error tracking via `@sentry/bun`.
- Unit tests for auto-publish (`bun test`).

### Changed

- All bot messages use Components V2.
- Auto-publish handler rewritten on the DB config.
- Durations formatted with `Temporal.Duration#toLocaleString` instead of `humanize-duration`.
- License changed from GPL-3.0 to MIT.
- Dependencies updated (discord.js 14.28, Mongoose 9, Agenda 6, TypeScript 7).

### Fixed

- Duplicate post reminders.
- No-pings automod rule check uses `NO_PINGS_RULE_IDS`.

[Unreleased]: https://github.com/supportmailapp/not-supportmail/compare/v4.1.0...HEAD
[4.1.0]: https://github.com/supportmailapp/not-supportmail/compare/v4.0.0...v4.1.0
[4.0.0]: https://github.com/supportmailapp/not-supportmail/releases/tag/v4.0.0
