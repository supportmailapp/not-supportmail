import type {
  ButtonInteraction,
  ContainerBuilder,
  MentionableSelectMenuInteraction,
  ModalSubmitInteraction,
  TextDisplayBuilder,
} from "discord.js";
import type {
  AutoPublishConfigData,
  AutoPublishTrigger,
} from "../models/autoPublishConfig.js";
import {
  AP_PREFIX,
  buildDeleteModal,
  buildNotesModal,
  renderAutoPublishMenu,
  renderCreatePrompt,
  type ApAction,
} from "../utils/autoPublish/menu.js";
import { missingPermLabels } from "../utils/autoPublish/perms.js";
import {
  createAutoPublishConfig,
  deleteAutoPublishConfig,
  getAutoPublishConfig,
  updateAutoPublishConfig,
} from "../utils/autoPublish/store.js";
import { ComponentsV2Flags } from "../utils/enums.js";
import { parseCustomId, SimpleText } from "../utils/main.js";

export const prefix = AP_PREFIX;

type Ctx =
  | ButtonInteraction
  | MentionableSelectMenuInteraction
  | ModalSubmitInteraction;

export async function run(ctx: Ctx) {
  const { component, firstParam: channelId } = parseCustomId(ctx.customId);
  if (!component || !channelId) return;
  const action = component as ApAction;

  // Modal submits from a slash command reply cannot be updated; only message-based ones can.
  if (ctx.isModalSubmit() && !ctx.isFromMessage()) return;

  const update = (components: (ContainerBuilder | TextDisplayBuilder)[]) =>
    (ctx as ButtonInteraction).update({ flags: ComponentsV2Flags, components });

  const menu = async (config: AutoPublishConfigData) =>
    update([
      renderAutoPublishMenu(
        config,
        await missingPermLabels(ctx.guild, config.channelId),
      ),
    ]);
  const createPrompt = () => update([renderCreatePrompt(channelId)]);

  if (action === "discard") {
    return update([SimpleText("Discarded.")]);
  }

  if (action === "create") {
    const existing = getAutoPublishConfig(channelId);
    if (existing) return menu(existing);
    return menu(await createAutoPublishConfig(channelId, ctx.user.id));
  }

  const config = getAutoPublishConfig(channelId);
  if (!config) return createPrompt();

  switch (action) {
    case "toggle": {
      const updated = await updateAutoPublishConfig(
        channelId,
        { enabled: !config.enabled },
        ctx.user.id,
      );
      return updated ? menu(updated) : createPrompt();
    }
    case "toggleEveryone": {
      const updated = await updateAutoPublishConfig(
        channelId,
        { publishOnEveryone: !config.publishOnEveryone },
        ctx.user.id,
      );
      return updated ? menu(updated) : createPrompt();
    }
    case "notes":
      if (!ctx.isButton()) return;
      return ctx.showModal(buildNotesModal(config));
    case "notesModal": {
      if (!ctx.isModalSubmit()) return;
      const notes = ctx.fields.getTextInputValue("notes");
      const updated = await updateAutoPublishConfig(
        channelId,
        { notes },
        ctx.user.id,
      );
      return updated ? menu(updated) : createPrompt();
    }
    case "triggers": {
      if (!ctx.isMentionableSelectMenu()) return;
      const triggers: AutoPublishTrigger[] = [
        ...ctx.users.keys().map((id) => ({ id, type: "user" as const })),
        ...ctx.roles.keys().map((id) => ({ id, type: "role" as const })),
      ];
      const updated = await updateAutoPublishConfig(
        channelId,
        { triggers },
        ctx.user.id,
      );
      return updated ? menu(updated) : createPrompt();
    }
    case "delete": {
      if (!ctx.isButton()) return;
      const name = ctx.guild?.channels.cache.get(channelId)?.name;
      return ctx.showModal(buildDeleteModal(channelId, name));
    }
    case "deleteModal": {
      if (!ctx.isModalSubmit()) return;
      if (!ctx.fields.getCheckbox("confirm")) return menu(config);
      await deleteAutoPublishConfig(channelId);
      return update([SimpleText(`Auto-publish config for <#${channelId}> deleted.`)]);
    }
  }
}
