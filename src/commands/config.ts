import {
  ChannelType,
  ChatInputCommandInteraction,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from "discord.js";
import { EphemeralV2Flags } from "../utils/enums.js";
import { buildErrorMessage } from "../utils/main.js";
import { getAutoPublishConfig } from "../utils/autoPublish/store.js";
import {
  renderAutoPublishMenu,
  renderCreatePrompt,
} from "../utils/autoPublish/menu.js";
import { missingPermLabels } from "../utils/autoPublish/perms.js";

export const data = new SlashCommandBuilder()
  .setName("config")
  .setContexts(0)
  .setDescription("Configure the bot")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand((sub) =>
    sub
      .setName("auto-publish")
      .setDescription("Configure auto-publishing for an announcement channel")
      .addChannelOption((op) =>
        op
          .setName("channel")
          .setDescription("The announcement channel")
          .addChannelTypes(ChannelType.GuildAnnouncement)
          .setRequired(true),
      ),
  );

export async function run(ctx: ChatInputCommandInteraction) {
  if (ctx.guildId !== Bun.env.GUILD_ID) {
    return ctx.reply(buildErrorMessage("This command only works in the support server."));
  }

  const channel = ctx.options.getChannel("channel", true);
  const config = getAutoPublishConfig(channel.id);

  if (!config) {
    return ctx.reply({
      flags: EphemeralV2Flags,
      components: [renderCreatePrompt(channel.id)],
    });
  }

  const missing = await missingPermLabels(ctx.guild, channel.id);
  return ctx.reply({
    flags: EphemeralV2Flags,
    components: [renderAutoPublishMenu(config, missing)],
  });
}
