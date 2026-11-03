import dayjs from "dayjs";
import {
  ApplicationCommand,
  type ClientEvents,
  Colors,
  ContainerBuilder,
  type GuildResolvable,
  userMention,
} from "discord.js";
import { DBUser } from "../../models/user.js";
import { ComponentsV2Flags } from "../../utils/enums.js";
import {
  buildButtonRows,
  fillTemplate,
  getRoleBots,
  getVoteConfig,
} from "../../utils/voteConfig.js";
import * as Sentry from "@sentry/bun";

// Which bots have a vote role, the DM text and the buttons all come from vote.yaml.

export async function loseVoteRole(
  oldMember: ClientEvents["guildMemberUpdate"][0],
  member: ClientEvents["guildMemberUpdate"][1],
) {
  const votesLost = (await getRoleBots()).filter(
    (bot) =>
      oldMember.roles.cache.has(bot.roleId) &&
      !member.roles.cache.has(bot.roleId),
  );

  if (votesLost.length === 0) return;

  const dbUser = await DBUser.findOne({ id: member.id });
  if (!dbUser || dbUser.voteLooseDM === false) return;

  let command: ApplicationCommand<{
    guild: GuildResolvable;
  }>;
  if (!member.client.application.commands.cache.size) {
    await member.client.application.commands.fetch({
      force: true,
      cache: true,
    });
  }
  const foundCommand = member.client.application.commands.cache.find(
    (c) => c.name === "vote-notification",
  );

  if (!foundCommand) {
    Sentry.captureMessage("vote-notification command not found");
    return;
  }

  command = foundCommand;
  const { roleLostText, roleLostFooter } = await getVoteConfig();
  const values = {
    user: userMention(member.id),
    bots: votesLost.map((v) => userMention(v.botId)).join(", "),
    time: `<t:${dayjs().unix()}:s>`,
    command: `</${command.name}:${command.id}>`,
  };

  const container = new ContainerBuilder()
    .setAccentColor(Colors.Gold)
    .addTextDisplayComponents(
      (t) => t.setContent(fillTemplate(roleLostText, values)),
      (t) => t.setContent(fillTemplate(roleLostFooter, values)),
    );

  await member
    .send({
      flags: ComponentsV2Flags,
      components: [container, ...buildButtonRows(votesLost)],
    })
    .catch(async () => {
      // Add member to "not send dms" list
      await DBUser.updateOne(
        { id: member.id },
        { voteLooseDM: false },
        { upsert: true },
      );
      console.debug(`Could not DM user ${member.id} about lost vote role.`);
    });
}
