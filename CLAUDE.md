# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Development
bun dev                    # Run bot in dev mode (uses .env.dev)

# Build & Type Check
bun run build              # Bundle to ./dist (cleans old build first)
bun typecheck              # Type check without emitting files

# Register slash commands with Discord
bun run register-dev       # Register to dev guild (uses .env.dev)
bun run register-prod      # Register globally (uses .env.production)
```

Unit tests: `bun test`. Do not put test files into `src/commands/`, `src/components/` or `src/events/`: every `.ts` file there is loaded as a module. Use `bun typecheck` for validation.

## Changelog and releases

`CHANGELOG.md` is maintained by hand (Keep a Changelog format). `package.json` has no `version` field on purpose: versions exist only as git tags (`vX.Y.Z`) and GitHub releases.

After every change that adds, changes or removes a feature (commands, components, events, jobs, config/env keys, deployment):

1. Add an entry under `## [Unreleased]` in `CHANGELOG.md`, in the matching section: `Breaking`, `Added`, `Changed`, `Removed`, `Fixed`. Write it from the operator's or user's view (command names, config keys), not as a commit log. Anything that needs action on deploy (new env var, config key, `vote.yaml` field, `sudo make install`) goes under `Breaking`.
2. Update `FEATURES.md` (feature overview) and, if setup changes, `README.md`.
3. Update this file if architecture, config sources or conventions change.

Pure refactors, dependency bumps without behavior change and docs-only edits need no changelog entry.

To cut a release: pick the next SemVer version (breaking entries mean a major bump), rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD`, add a fresh empty `## [Unreleased]` above it, update the compare links at the bottom, commit, then tag `vX.Y.Z` and create the GitHub release with that section as notes (`gh release create vX.Y.Z --title "vX.Y.Z" --notes-file <section>`).

## Production Deployment

systemd on the shared SupportMail server (Ubuntu 24.04), independent of the SupportMail stack: own user `helper`, checkout `/home/helper/bot`. Only MongoDB (`mongod.service`) is shared; Valkey runs in a Docker container that is not managed here. No pm2.

- `deploy/systemd/sm-helper.service`: template (`@...@` placeholders) rendered by the `Makefile`. `Wants=mongod.service` (not `Requires=`: a stopped mongod must not stop the bot, Mongoose reconnects), waits for port 27017 via `deploy/wait-for-mongo.sh`, `Restart=always`.
- `deploy/sudoers-sm-helper`: lets `helper` start/stop/restart only `sm-helper.service` (exact form, with the suffix) without a password.
- `Makefile` (run by a sudo user: `cd /home/helper/bot && sudo make <target>`): `install`, `migrate` (one-time cutover from pm2), `status`, `logs`, `uninstall`.
- `scripts/deploy.sh` (as `helper`: `bash ~/bot/scripts/deploy.sh`): pull, `bun install`, build, restart. Changes to `deploy/` or `Makefile` are only applied by re-running `sudo make install`.

Logs go to journald: `journalctl -u sm-helper -f`.

## Architecture

**SupportMail Helper** is a Discord bot (discord.js v14, Bun runtime, MongoDB/Mongoose) for automating support server operations.

### Module loading pattern (`src/index.ts`)

At startup, the bot dynamically scans and loads three module types from their directories:

- **`src/commands/`** — Slash command handlers. Each file exports `data` (SlashCommandBuilder) and `run(interaction)`.
- **`src/events/`** — Discord event listeners. Folder names match discord.js event names (e.g. `messageCreate/`). Multiple handler files per event are supported.
- **`src/components/`** — Button/modal/select menu handlers. Routed by custom ID prefix. IDs starting with `~/` are ignored.

### Custom ID routing

Component interactions use a structured custom ID: `prefix/path?param1/param2`. The `parseCustomId()` utility in `src/utils/main.ts` parses these. Handlers are matched by prefix.

### Ban appeals

`src/components/appeal.ts` relays the buttons and overflow menu items (needs discord.js 14.29 or newer) of the appeals app (`appeal/<action>?<appeal number>`) and holds no rules of its own: `src/utils/appeals/client.ts` signs a `HelperInteraction` (`@supportmailapp/shared`) and sends it to `APPEALS_URL`.

- The Journal note is never sent to `appeals`. It is posted in the thread before the decision (which locks the thread) and deleted if the decision fails.
- Typed text never goes to Sentry or a log. Report failures with `reportFailure`, never `captureException(error)`: a `DiscordAPIError` holds the request body.
- `src/index.ts` keeps every event listener out of the forums in `APPEAL_FORUM_CHANNEL_IDS` (`isAppealForumEvent`). A listener registered elsewhere has to check that itself.
- `deployCommands` sets `integration_types: [0]`, because users can install the app to get appeal DMs.

### Configuration

Config sources (`config.json` and the env files are merged in `src/config.ts`; the rest are loaded separately):

- **`config.json`** (git-ignored) — server-specific config validated against `config-schema.json`. Defines auto-thread channels, flag removal rules, join role configs, developer list, `ghostPingExclude` and `jsonFormatChannels` (channel, parent or category IDs where raw JSON pastes get a "Show formatted JSON" reply; needs `DB_ENCRYPTION_KEY`). Channel-tree matching (channel, parent, category) goes through `src/utils/channelTree.ts`.
- **Encrypted DB fields** (e.g. `PrettyJson.json`) use schema setters/getters backed by `src/utils/crypto.ts` (AES-256-GCM, `DB_ENCRYPTION_KEY`). The getter throws on a wrong key or tampering, so read them only from hydrated documents, never via `.lean()`.
- **`.env.dev` / `.env.production`** — all Discord IDs (bot token, channel/role/tag IDs), MongoDB URI, Sentry DSN.
- **Auto-publish** is DB-backed (collection `autoPublishConfigs`, model `src/models/autoPublishConfig.ts`, logic in `src/utils/autoPublish/`), not in `config.json`. Edit via `/config auto-publish channel:<announcement channel>` (Manage Server). The bot needs Manage Messages (plus Send/View) in announcement channels to crosspost others' messages; the menu warns when they are missing.
- **`vote.yaml`** (git-ignored, template `example.vote.yaml`) — vote message text, role-lost DM text/footer, and the vote bots (link button, optional `botId` + `roleId` for role-loss watching). Loaded by `src/utils/voteConfig.ts`; re-read on file change, falls back to `example.vote.yaml` if missing or invalid. Used by `/vote`, the daily `voteReminder` job and `looseVoteRole`.
- `config.isDev` (`NODE_ENV === "development"`) — controls cache backend (node-cache vs Valkey) and other dev/prod branches.

### Scheduling (Agenda.js)

`src/scheduler/agenda.ts` initializes Agenda with MongoDB. Jobs live in `src/scheduler/jobs/`. The `voteReminder` job runs daily; `postReminder` (24h) and `postAutoClose` (48h, closes the post like `/question solve`) are scheduled per post as a pair and cancelled as a pair. Use `src/utils/agendaHelper.ts` helpers when creating or cancelling jobs (delays: `POST_REMINDER_DELAY_HOURS`, `POST_AUTOCLOSE_DELAY_HOURS`). `src/scripts/fixPostReminders.ts` repairs/backfills both job types (`--dry`, `--days=N`).

### Caching (`src/caches/`)

`src/caches/redisCache.ts` exports `RedisCache<T>`, a typed key/value cache with a namespace+TTL config. In dev (`config.isDev`) it uses an in-process `@cacheable/node-cache`; in prod it uses Bun's Redis client against a local Valkey server. Values are JSON-serialized — no class instances. All cache modules wrap `RedisCache` and re-export typed `get`/`set`/`del`/`take` helpers. `take()` atomically reads and deletes an entry.

`ghostPingCache` stores `{ content, authorId, channelId, guildId, userMentions, roleMentions }` keyed `channelId:messageId`. Both `messageDelete` and `messageUpdate` handlers consume it. The `userMentions`/`roleMentions` arrays track only IDs that were present at send time — mentions added via edit are never added, so removing them later cannot trigger a false alert.

### Discord message format (Components V2)

All bot messages use Discord's Components V2 API — **never plain `content` strings**. Key patterns:

- `ComponentsV2Flags` — required flag for any Components V2 message (non-ephemeral)
- `EphemeralV2Flags` — combines ephemeral + Components V2 (for interaction replies)
- Both are exported from `src/utils/enums.ts`
- `buildErrorMessage(text)` / `buildSuccessMessage(text)` — standard ephemeral response helpers in `src/utils/main.ts`
- `SimpleText(text)` — wraps a string in `TextDisplayBuilder` for use inside `ContainerBuilder`

### Support post lifecycle

Support forum posts are the central object of most features. `src/models/supportPosts.ts` stores post metadata. The `canUpdateSupportPost()` utility in `src/utils/main.ts` enforces permission checks before any state changes. Post state is changed via subcommands on `/question` (`solve`, `unsolve`, `dev`, `unreview`, `repl-needed`, `wrong-channel`).

**Tags: always go through `src/utils/supportTags.ts`.** Never write `appliedTags` directly on a support post — use `applySupportTags(thread, { add, remove }, editOptions?)`. It enforces the invariant that every open post carries the bot-managed `unresolved` tag (`TAG_UNRESOLVED`, configured as a _moderated_ forum tag so users can't apply or remove it), drops it once the post reaches a terminal state (`solved` or `wrongChannel`), and respects Discord's 5-tag cap.

`STATE_TAGS` (`solved`, `dev`, `wrongChannel`, `replNeeded`) is the set that halts the bot's follow-up nudges — use `hasStateTag(tags)` for that check. It deliberately excludes `unresolved`: including it would silence the post reminder and suggest-solve for every post in the forum.

### Key env variables

| Variable                                   | Purpose                                                   |
| ------------------------------------------ | --------------------------------------------------------- |
| `BOT_TOKEN`, `CLIENT_ID`, `GUILD_ID`       | Discord auth                                              |
| `CHANNEL_SUPPORT_FORUM`                    | Main forum channel                                        |
| `TAG_SOLVED`, `TAG_DEV`, `TAG_REPL_NEEDED` | Forum post tags                                           |
| `TAG_UNRESOLVED`                           | Bot-managed "open post" tag; set it to a moderated tag    |
| `ROLE_THREAD_MANAGER`, `ROLE_DEVELOPER`    | Permission roles                                          |
| `MONGO_URI`                                | MongoDB connection                                        |
| `DB_ENCRYPTION_KEY`                        | AES-256-GCM key for encrypted DB fields (64 hex chars)    |
| `APPEALS_URL`, `APPEALS_SIGNING_KEY`       | Ban appeals app and the private key for signed calls      |
| `APPEAL_FORUM_CHANNEL_IDS`                 | Staff forums of appeals, ignored by all event listeners   |
| `SENTRY_DSN`                               | Error tracking (via `instrument.js` preloaded at startup) |
