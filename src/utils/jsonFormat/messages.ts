import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  EmbedBuilder,
  FileBuilder,
  MessageFlags,
  type InteractionReplyOptions,
  type MessageReplyOptions,
} from "discord.js";
import { Types } from "mongoose";
import { ComponentsV2Flags, EphemeralV2Flags } from "../enums.js";
import { SimpleText, buildErrorMessage } from "../main.js";

export const PRETTY_JSON_PREFIX = "prettyJson";

const EMBED_DESCRIPTION_LIMIT = 4096;

/** Returns the param only if it is a valid 24-hex ObjectId string. */
export function parsePrettyJsonId(param: string | null): string | null {
  if (!param) return null;
  return /^[0-9a-fA-F]{24}$/.test(param) && Types.ObjectId.isValid(param)
    ? param
    : null;
}

export function buildPrettyJsonReply(id: string): MessageReplyOptions {
  return {
    flags: ComponentsV2Flags,
    allowedMentions: { repliedUser: false },
    components: [
      new ContainerBuilder()
        .addTextDisplayComponents(
          SimpleText("here is your code, just formatted for better reading"),
        )
        .addActionRowComponents(
          new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
              .setCustomId(`${PRETTY_JSON_PREFIX}?${id}`)
              .setLabel("Show formatted JSON")
              .setStyle(ButtonStyle.Secondary),
          ),
        ),
    ],
  };
}

export function buildPrettyJsonResponse(json: string): InteractionReplyOptions {
  const block = "```json\n" + json + "\n```";
  // A literal ``` inside the JSON would close the embed code fence early.
  if (block.length <= EMBED_DESCRIPTION_LIMIT && !json.includes("```")) {
    return {
      flags: MessageFlags.Ephemeral,
      embeds: [new EmbedBuilder().setDescription(block)],
    };
  }
  return {
    flags: EphemeralV2Flags,
    components: [
      new ContainerBuilder()
        .addTextDisplayComponents(
          SimpleText(
            "The formatted JSON cannot be displayed here, so it is attached as a file.",
          ),
        )
        .addFileComponents(new FileBuilder().setURL("attachment://formatted.json")),
    ],
    files: [new AttachmentBuilder(Buffer.from(json), { name: "formatted.json" })],
  };
}

export function buildPrettyJsonExpired(): InteractionReplyOptions {
  return buildErrorMessage(
    "This JSON has expired and was removed after 30 days.",
  ) as InteractionReplyOptions;
}
