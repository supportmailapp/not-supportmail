import { ChatInputCommandInteraction, SlashCommandBuilder } from "discord.js";
import { buildVoteMessage } from "../utils/voteConfig.js";
import { EphemeralV2Flags } from "../utils/enums.js";

export const data = new SlashCommandBuilder()
  .setName("vote")
  .setDescription("Vote for the bots!");

export async function run(ctx: ChatInputCommandInteraction) {
  const voteMessage = await buildVoteMessage();
  return ctx.reply({
    flags: EphemeralV2Flags,
    components: voteMessage.components,
  });
}
