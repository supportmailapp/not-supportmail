import type { HelperResponse } from "@supportmailapp/shared/types";
import type {
  ButtonInteraction,
  MenuActionItemInteraction,
  ModalSubmitInteraction,
} from "discord.js";
import { reportFailure, sendToAppeals } from "../utils/appeals/client.js";
import {
  buildFailure,
  buildNote,
  buildPopup,
  buildSuccess,
  hasNote,
  parseAppealId,
} from "../utils/appeals/texts.js";
import { userLocale, userTexts } from "../utils/appeals/userTexts.js";
import { ComponentsV2Flags, EphemeralFlags } from "../utils/enums.js";
import { buildErrorMessage, parseCustomId } from "../utils/main.js";

/** The buttons and menu items that `appeals` puts on its messages, and their popups. */
export const prefix = "appeal";

type AppealInteraction =
  ButtonInteraction | MenuActionItemInteraction | ModalSubmitInteraction;

/** Never throws: the router gives errors to Sentry as they are, with what was typed. */
export async function run(ctx: AppealInteraction) {
  try {
    await handle(ctx);
  } catch (error) {
    reportFailure("interaction", error);
  }
}

async function handle(ctx: AppealInteraction) {
  // Only the appellant's button speaks their language, the staff forum stays English.
  // Read from the ID, because a dead button has no parsed action.
  const locale =
    parseCustomId(ctx.customId).component === "user-reply"
      ? userLocale(ctx.locale)
      : "en";
  const target = parseAppealId(ctx.customId);
  if (!target) {
    await ctx.reply(buildErrorMessage(userTexts(locale).deadButton));
    return;
  }
  const { action, appealId } = target;

  // Discord allows 3 seconds for a popup, so nobody is asked before it opens.
  if (!ctx.isModalSubmit() && action !== "retry") {
    await ctx.showModal(buildPopup(ctx.customId, action, appealId, locale));
    return;
  }

  await ctx.deferReply({ flags: EphemeralFlags });
  const text = ctx.isModalSubmit()
    ? ctx.fields.getTextInputValue("message")
    : null;
  const note =
    ctx.isModalSubmit() && hasNote(action)
      ? ctx.fields.getTextInputValue("note")?.trim() || null
      : null;

  const response = await withNote(ctx, note, () =>
    sendToAppeals(
      {
        interactionId: ctx.id,
        action,
        appealId,
        userId: ctx.user.id,
        text,
      },
      locale,
    ),
  );
  await ctx.editReply({
    flags: ComponentsV2Flags,
    ...(response.ok
      ? buildSuccess(response.message)
      : buildFailure(response.error, text, note, locale)),
  });
}

/**
 * Posts the note in the thread, then decides, and removes the note if that failed. The other way
 * round would be simpler, but a decision locks the thread, and the note would knock at a closed door.
 */
async function withNote(
  ctx: AppealInteraction,
  note: string | null,
  decide: () => Promise<HelperResponse>,
): Promise<HelperResponse> {
  if (!note) return decide();

  let posted;
  try {
    const channel =
      ctx.channel ?? (await ctx.client.channels.fetch(ctx.channelId!));
    if (!channel?.isSendable()) throw { name: "not sendable" };
    posted = await channel.send(buildNote(ctx.user.id, note));
  } catch (error) {
    reportFailure("note", error);
    return {
      ok: false,
      error: "The Journal note could not be posted, so nothing was decided.",
    };
  }

  const response = await decide();
  if (response.ok) return response;
  try {
    await posted.delete();
    return response;
  } catch (error) {
    reportFailure("note removal", error);
    return {
      ok: false,
      error: `${response.error} Your Journal note could not be removed from the thread.`,
    };
  }
}
