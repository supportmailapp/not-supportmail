import type { HelperAction } from "@supportmailapp/shared/types";
import {
  Colors,
  ContainerBuilder,
  LabelBuilder,
  ModalBuilder,
  TextInputStyle,
} from "discord.js";
import { ComponentsV2Flags } from "../enums.js";
import { parseCustomId, SimpleText } from "../main.js";
import { type Locale, userTexts } from "./userTexts.js";

// The popups and messages of the appeal buttons. `appeals` builds the buttons, with the custom ID
// `appeal/<action>?<appeal number>`. Each popup carries the ID of its button.

const MESSAGE_MAX = 2000;
const NOTE_MAX = 1000;
/** Leaves room for both texts, since a message holds 4,000 characters. */
const ERROR_MAX = 500;

type PopupAction = Exclude<HelperAction, "retry">;

const POPUPS: Record<
  PopupAction,
  { title: (id: number) => string; label: string; hint: string; note: boolean }
> = {
  reply: {
    title: (id) => `Reply to appeal #${id}`,
    label: "Message",
    hint: "Sent to the appellant.",
    note: false,
  },
  approve: {
    title: (id) => `Approve appeal #${id}`,
    label: "Message",
    hint: "Sent to the appellant once the ban is lifted.",
    note: true,
  },
  decline: {
    title: (id) => `Decline appeal #${id}`,
    label: "Message",
    hint: "Sent to the appellant with the decision.",
    note: true,
  },
  "user-reply": { ...userTexts("en"), note: false },
};

export function parseAppealId(
  customId: string,
): { action: HelperAction; appealId: number } | null {
  const { component, params } = parseCustomId(customId);
  const action = component ?? "";
  if (action !== "retry" && !Object.hasOwn(POPUPS, action)) return null;
  // At most 15 digits, so that it is still an exact number.
  if (params.length !== 1 || !/^[1-9]\d{0,14}$/.test(params[0]!)) return null;
  return { action: action as HelperAction, appealId: Number(params[0]) };
}

export function buildPopup(
  customId: string,
  action: PopupAction,
  appealId: number,
  locale: Locale = "en",
): ModalBuilder {
  const { title, label, hint, note } =
    action === "user-reply"
      ? { ...userTexts(locale), note: false }
      : POPUPS[action];
  const popup = new ModalBuilder()
    .setCustomId(customId)
    .setTitle(title(appealId))
    .addLabelComponents(
      new LabelBuilder()
        .setLabel(label)
        .setDescription(hint)
        .setTextInputComponent((input) =>
          input
            .setCustomId("message")
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true)
            .setMaxLength(MESSAGE_MAX),
        ),
    );
  if (note) {
    popup.addLabelComponents(
      new LabelBuilder()
        .setLabel("Journal note")
        .setDescription("Posted in this thread. The appellant never sees it.")
        .setTextInputComponent((input) =>
          input
            .setCustomId("note")
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(false)
            .setMaxLength(NOTE_MAX),
        ),
    );
  }
  return popup;
}

export const hasNote = (action: HelperAction) =>
  action !== "retry" && POPUPS[action].note;

const build = (color: number, texts: string[]) => ({
  components: [
    new ContainerBuilder()
      .setAccentColor(color)
      .addTextDisplayComponents(texts.map((text) => SimpleText(text))),
  ],
  allowedMentions: { parse: [] },
});

export const buildNote = (userId: string, note: string) => ({
  flags: ComponentsV2Flags,
  ...build(Colors.Grey, [`**Journal note** by <@${userId}>`, note]),
});

export const buildSuccess = (message: string) => build(Colors.Green, [message]);

/** In a code block, so that it can be copied as typed. Not if it would end the block itself. */
const fenced = (text: string) =>
  text.includes("```") ? text : `\`\`\`\n${text}\n\`\`\``;

/**
 * Usually one block. discord.js refuses blocks over 4,000 UTF-16 units, and 2,000 emoji are already
 * that many before the code block around them. So such a text is split, between two emoji.
 */
function asTyped(text: string): string[] {
  if (fenced(text).length <= 4000) return [fenced(text)];
  const characters = [...text];
  const half = Math.ceil(characters.length / 2);
  return [characters.slice(0, half), characters.slice(half)].map((part) =>
    fenced(part.join("")),
  );
}

/** The error and everything that was typed, so that nobody has to write it twice. */
export function buildFailure(
  error: string,
  message: string | null,
  note: string | null,
  locale: Locale = "en",
) {
  const texts = [`:x: ${error.slice(0, ERROR_MAX)}`];
  if (message) {
    texts.push(`-# ${userTexts(locale).yourMessage}`, ...asTyped(message));
  }
  if (note) texts.push("-# Your Journal note:", ...asTyped(note));
  return build(Colors.DarkRed, texts);
}
