import * as Sentry from "@sentry/bun";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  type MessageCreateOptions,
} from "discord.js";
import { resolve } from "node:path";
import { ComponentsV2Flags } from "./enums.js";

/**
 * Vote message configuration, read from `vote.yaml` (git-ignored). Falls back
 * to `example.vote.yaml` when the file is missing or invalid.
 * Parsed with Bun's built-in YAML parser.
 */

export type VoteBot = {
  key: string;
  label: string;
  url: string;
  emoji?: { id: string; name: string; animated: boolean };
  botId?: string;
  roleId?: string;
};

export type VoteConfig = {
  messageText: string;
  roleLostText: string;
  roleLostFooter: string;
  bots: VoteBot[];
};

const MAX_BOTS = 25; // 5 rows x 5 buttons
const EMOJI_RE = /^<(a?):(\w{2,32}):(\d{17,20})>$/;

const configPath = () => resolve(process.cwd(), "vote.yaml");
const examplePath = () => resolve(process.cwd(), "example.vote.yaml");

function str(value: unknown, path: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${path} must be a non-empty string`);
  }
  return value;
}

function optStr(value: unknown, path: string): string | undefined {
  return value === undefined || value === null ? undefined : str(value, path);
}

function parseConfig(raw: string): VoteConfig {
  const doc = Bun.YAML.parse(raw) as any;
  if (!doc || typeof doc !== "object") throw new Error("root must be a map");

  if (!Array.isArray(doc.bots) || doc.bots.length === 0) {
    throw new Error("bots must be a non-empty list");
  }
  if (doc.bots.length > MAX_BOTS) {
    throw new Error(`bots can have at most ${MAX_BOTS} entries`);
  }

  const bots = doc.bots.map((b: any, i: number): VoteBot => {
    const p = `bots[${i}]`;
    const bot: VoteBot = {
      key: str(b?.key, `${p}.key`),
      label: str(b?.label, `${p}.label`),
      url: str(b?.url, `${p}.url`),
      botId: optStr(b?.botId, `${p}.botId`),
      roleId: optStr(b?.roleId, `${p}.roleId`),
    };
    const emoji = optStr(b?.emoji, `${p}.emoji`);
    if (emoji) {
      const m = EMOJI_RE.exec(emoji.trim());
      if (!m) throw new Error(`${p}.emoji must look like <:name:id>`);
      bot.emoji = { animated: m[1] === "a", name: m[2]!, id: m[3]! };
    }
    if (bot.roleId && !bot.botId) {
      throw new Error(`${p}.botId is required when roleId is set`);
    }
    return bot;
  });

  return {
    messageText: str(doc.message?.text, "message.text"),
    roleLostText: str(doc.roleLost?.text, "roleLost.text"),
    roleLostFooter: str(doc.roleLost?.footer, "roleLost.footer"),
    bots,
  };
}

const cache = new Map<string, { modified: number; config: VoteConfig }>();

async function readFile(path: string): Promise<VoteConfig | null> {
  const file = Bun.file(path);
  if (!(await file.exists())) return null;
  const hit = cache.get(path);
  if (hit && hit.modified === file.lastModified) return hit.config;
  const config = parseConfig(await file.text());
  cache.set(path, { modified: file.lastModified, config });
  return config;
}

/** Loads the vote config. Re-parses only when the file changed. */
export async function getVoteConfig(): Promise<VoteConfig> {
  try {
    const config = await readFile(configPath());
    if (config) return config;
  } catch (error) {
    Sentry.captureException(error, {
      extra: { context: "vote.yaml is invalid, using example.vote.yaml" },
    });
  }
  const fallback = await readFile(examplePath());
  if (!fallback) throw new Error("Neither vote.yaml nor example.vote.yaml found");
  return fallback;
}

export function buildVoteButton(bot: VoteBot) {
  return new ButtonBuilder({
    style: ButtonStyle.Link,
    label: bot.label,
    url: bot.url,
    ...(bot.emoji ? { emoji: bot.emoji } : {}),
  });
}

/** Link buttons for the given bots, 5 per action row. */
export function buildButtonRows(bots: VoteBot[]) {
  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  for (let i = 0; i < bots.length; i += 5) {
    rows.push(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        bots.slice(i, i + 5).map(buildVoteButton),
      ),
    );
  }
  return rows;
}

/** The message sent by the daily reminder and `/vote`. */
export async function buildVoteMessage(): Promise<MessageCreateOptions> {
  const { messageText, bots } = await getVoteConfig();
  return {
    flags: ComponentsV2Flags,
    components: [
      new ContainerBuilder()
        .setAccentColor(0x0099ff)
        .addTextDisplayComponents((t) => t.setContent(messageText.trim())),
      ...buildButtonRows(bots),
    ],
  };
}

/** Bots that have a vote role, i.e. the ones watched for role loss. */
export async function getRoleBots() {
  const { bots } = await getVoteConfig();
  return bots.filter(
    (b): b is VoteBot & { roleId: string; botId: string } =>
      !!b.roleId && !!b.botId,
  );
}

/** Fills the `{placeholder}`s of a template. Unknown ones stay as written. */
export function fillTemplate(template: string, values: Record<string, string>) {
  return template
    .trim()
    .replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
}
