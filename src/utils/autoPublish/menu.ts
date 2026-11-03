import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Colors,
  ContainerBuilder,
  LabelBuilder,
  MentionableSelectMenuBuilder,
  ModalBuilder,
  SectionBuilder,
  SeparatorBuilder,
  TextInputStyle,
} from "discord.js";
import type { AutoPublishConfigData } from "../../models/autoPublishConfig";
import { SimpleText } from "../main";

export const AP_PREFIX = "autoPublish";

export type ApAction =
  | "toggle"
  | "toggleEveryone"
  | "notes"
  | "notesModal"
  | "triggers"
  | "delete"
  | "deleteModal"
  | "create"
  | "discard";

export function apId(action: ApAction, channelId: string): string {
  return `${AP_PREFIX}/${action}?${channelId}`;
}

export function renderAutoPublishMenu(
  config: AutoPublishConfigData,
  missingPerms: string[],
): ContainerBuilder {
  const id = config.channelId;
  const container = new ContainerBuilder().setAccentColor(
    config.enabled ? Colors.Green : Colors.Grey,
  );

  const heading = [`## Auto-publish: <#${id}>`];
  if (config.updatedBy && config.updatedAt) {
    const ts = Math.floor(new Date(config.updatedAt).getTime() / 1000);
    heading.push(`-# Last edited by <@${config.updatedBy}> <t:${ts}:R>`);
  }
  container.addTextDisplayComponents(SimpleText(heading));

  if (missingPerms.length) {
    container.addTextDisplayComponents(
      SimpleText(
        `⚠️ I'm missing ${missingPerms.join(", ")} here, so nothing will be published.`,
      ),
    );
  }

  container
    .addSeparatorComponents(new SeparatorBuilder())
    .addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(
          SimpleText(`**Status:** ${config.enabled ? "Enabled" : "Disabled"}`),
        )
        .setButtonAccessory(
          new ButtonBuilder()
            .setCustomId(apId("toggle", id))
            .setLabel(config.enabled ? "Disable" : "Enable")
            .setStyle(
              config.enabled ? ButtonStyle.Secondary : ButtonStyle.Success,
            ),
        ),
      new SectionBuilder()
        .addTextDisplayComponents(
          SimpleText([
            `**Publish on @everyone:** ${config.publishOnEveryone ? "On" : "Off"}`,
            "-# Also publish messages that mention @everyone or @here, even if no trigger matches.",
          ]),
        )
        .setButtonAccessory(
          new ButtonBuilder()
            .setCustomId(apId("toggleEveryone", id))
            .setLabel(config.publishOnEveryone ? "Turn off" : "Turn on")
            .setStyle(
              config.publishOnEveryone
                ? ButtonStyle.Secondary
                : ButtonStyle.Success,
            ),
        ),
      new SectionBuilder()
        .addTextDisplayComponents(
          SimpleText([
            "**Notes**",
            config.notes ? config.notes : "-# No notes",
          ]),
        )
        .setButtonAccessory(
          new ButtonBuilder()
            .setCustomId(apId("notes", id))
            .setLabel("Edit notes")
            .setStyle(ButtonStyle.Secondary),
        ),
    )
    .addSeparatorComponents(new SeparatorBuilder())
    .addTextDisplayComponents(
      SimpleText([
        "**Triggers**",
        config.triggers.length
          ? "-# Messages are published only when they mention one of the selected users or roles."
          : "-# No triggers selected: every message in this channel is published. Select users or roles to publish only messages that mention them.",
      ]),
    )
    .addActionRowComponents(
      new ActionRowBuilder<MentionableSelectMenuBuilder>().addComponents(
        new MentionableSelectMenuBuilder()
          .setCustomId(apId("triggers", id))
          .setPlaceholder("Select trigger users or roles")
          .setMinValues(0)
          .setMaxValues(25)
          .setDefaultValues(
            config.triggers.map((t) => ({ id: t.id, type: t.type })) as never,
          ),
      ),
    )
    .addSeparatorComponents(new SeparatorBuilder())
    .addActionRowComponents(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(apId("delete", id))
          .setLabel("Delete config")
          .setStyle(ButtonStyle.Danger),
      ),
    );

  return container;
}

export function renderCreatePrompt(channelId: string): ContainerBuilder {
  return new ContainerBuilder()
    .setAccentColor(Colors.Grey)
    .addTextDisplayComponents(
      SimpleText([
        `## Auto-publish: <#${channelId}>`,
        "No config yet for this channel. Create one?",
      ]),
    )
    .addActionRowComponents(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(apId("create", channelId))
          .setLabel("Yes, create")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(apId("discard", channelId))
          .setLabel("Discard")
          .setStyle(ButtonStyle.Secondary),
      ),
    );
}

export function buildNotesModal(config: AutoPublishConfigData): ModalBuilder {
  return new ModalBuilder()
    .setCustomId(apId("notesModal", config.channelId))
    .setTitle("Auto-publish notes")
    .addLabelComponents(
      new LabelBuilder().setLabel("Notes").setTextInputComponent((ti) => {
        ti.setCustomId("notes")
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(false)
          .setMaxLength(1000);
        if (config.notes) ti.setValue(config.notes);
        return ti;
      }),
    );
}

const DELETE_TITLE_PREFIX = "Delete auto-publish for #";
const MODAL_TITLE_MAX = 45;

export function buildDeleteModal(
  channelId: string,
  channelName?: string,
): ModalBuilder {
  let title = "Delete auto-publish for #channel?";
  if (channelName) {
    const room = MODAL_TITLE_MAX - DELETE_TITLE_PREFIX.length - 1; // 1 for "?"
    let name = channelName;
    if (channelName.length > room) {
      // Cut by code point (never split a surrogate pair); validator counts UTF-16 units.
      let kept = "";
      for (const ch of channelName) {
        if (kept.length + ch.length > room - 1) break;
        kept += ch;
      }
      name = `${kept}…`;
    }
    title = `${DELETE_TITLE_PREFIX}${name}?`;
  }
  return new ModalBuilder()
    .setCustomId(apId("deleteModal", channelId))
    .setTitle(title)
    .addLabelComponents(
      new LabelBuilder()
        .setLabel("Yes, delete this config")
        .setCheckboxComponent((cb) =>
          cb.setCustomId("confirm").setDefault(false),
        ),
    );
}
