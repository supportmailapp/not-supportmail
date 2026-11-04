import * as Sentry from "@sentry/bun";
import { ButtonInteraction } from "discord.js";
import { PrettyJson } from "../models/prettyJson.js";
import {
  PRETTY_JSON_PREFIX,
  buildPrettyJsonExpired,
  buildPrettyJsonResponse,
  parsePrettyJsonId,
} from "../utils/jsonFormat/messages.js";
import { buildErrorMessage, parseCustomId } from "../utils/main.js";

export const prefix = PRETTY_JSON_PREFIX;

export async function run(ctx: ButtonInteraction) {
  const id = parsePrettyJsonId(parseCustomId(ctx.customId).firstParam);
  const doc = id ? await PrettyJson.findById(id) : null;

  if (!doc) return ctx.reply(buildPrettyJsonExpired());

  let json: string;
  try {
    // Hydrated doc only: the getter decrypts and throws on wrong key / tampering.
    json = doc.json;
  } catch (err) {
    Sentry.captureException(err, { extra: { prettyJsonId: id } });
    return ctx.reply(buildErrorMessage("Could not read this JSON."));
  }

  return ctx.reply(buildPrettyJsonResponse(json));
}
