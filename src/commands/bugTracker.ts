import {
  ChatInputCommandInteraction,
  MessageFlags,
  SeparatorBuilder,
  SlashCommandBuilder,
  SlashCommandIntegerOption,
} from "discord.js";
import { DBUser } from "../models/user.js";
import { DBBugLeaderboardMessage } from "../models/bugLeaderboardMessage.js";
import {
  buildBugsLeaderboardContent,
  SimpleText,
  updateBugsLeaderboardMessage,
} from "../utils/main.js";

const BUG_TRACKER_THRESHOLD = 5;

const countOption = (desc: string) =>
  new SlashCommandIntegerOption()
    .setName("count")
    .setDescription(desc)
    .addChoices(
      Array.from({ length: 10 }, (_, i) => ({
        name: String(i + 1),
        value: i + 1,
      })),
    );

export const data = new SlashCommandBuilder()
  .setName("bugs")
  .setContexts(0)
  .setDescription("Bug hunter commands")
  .addSubcommand((sub) =>
    sub
      .setName("add")
      .setDescription("Increment bug count for a user")
      .addUserOption((option) =>
        option
          .setName("user")
          .setDescription("The user to increment bug count for")
          .setRequired(true),
      )
      .addIntegerOption(countOption("How many bugs to add (defaults to 1)")),
  )
  .addSubcommand((sub) =>
    sub
      .setName("remove")
      .setDescription("Decrement bug count for a user")
      .addUserOption((option) =>
        option
          .setName("user")
          .setDescription("The user to decrement bug count for")
          .setRequired(true),
      )
      .addIntegerOption(countOption("How many bugs to remove (defaults to 1)")),
  )
  .addSubcommand((sub) =>
    sub
      .setName("leaderboard-channel")
      .setDescription(
        "Post the auto-updating bug leaderboard into this channel",
      ),
  );

export async function run(ctx: ChatInputCommandInteraction) {
  if (!ctx.inCachedGuild()) return; // TS bullshit
  const subcommand = ctx.options.getSubcommand(true);

  if (!ctx.member.roles.cache.has(Bun.env.ROLE_DEVELOPER!)) {
    await ctx.reply({
      flags: MessageFlags.IsComponentsV2 | 64,
      components: [
        SimpleText("Nice try! Only developers can award bug-finding glory."),
      ],
    });
    return;
  }

  if (subcommand === "leaderboard-channel") {
    if (!ctx.channel?.isSendable()) {
      await ctx.reply({
        flags: MessageFlags.IsComponentsV2 | 64,
        components: [
          SimpleText("This channel type can't host the leaderboard."),
        ],
      });
      return;
    }

    const content = await buildBugsLeaderboardContent();
    const message = await ctx.channel.send(content);
    await DBBugLeaderboardMessage.findOneAndUpdate(
      { guildId: ctx.guildId },
      {
        guildId: ctx.guildId,
        channelId: message.channelId,
        messageId: message.id,
      },
      { upsert: true },
    );

    await ctx.reply({
      flags: MessageFlags.IsComponentsV2 | 64,
      components: [
        SimpleText("Bug leaderboard posted! It'll auto-update from now on."),
      ],
    });
    return;
  }

  let member = ctx.options.getMember("user");
  if (!member) {
    member = await ctx.guild.members
      .fetch(ctx.options.getUser("user")!.id)
      .catch(null as any);
  }
  if (!member) {
    // Should really not happen, but just in case
    await ctx.reply({
      flags: MessageFlags.IsComponentsV2 | 64,
      components: [SimpleText("User not found!")],
    });
    return;
  }

  let dbUser = await DBUser.findOne({ id: member.id });
  if (!dbUser) {
    dbUser = await DBUser.create({
      id: member!.id,
      username: member.user.username,
      displayName: member.displayName || member.user.username,
    });
  }

  const count = ctx.options.getInteger("count") ?? 1;

  if (subcommand === "add") {
    const newCount = dbUser.stats.bugsReported + count;
    await dbUser.updateOne({
      $set: {
        "stats.bugsReported": newCount,
      },
    });

    let roleAdded = false;
    if (
      newCount >= BUG_TRACKER_THRESHOLD &&
      !member.roles.cache.has(Bun.env.ROLE_BUG_HUNTER!)
    ) {
      await member.roles.add(Bun.env.ROLE_BUG_HUNTER!);
      roleAdded = true;
    }

    const comps: any[] = [
      SimpleText(
        `Bug count incremented for ${member.user.displayName}! Total bugs reported: ${newCount}`,
      ),
    ];
    if (roleAdded) {
      comps.push(
        new SeparatorBuilder(),
        SimpleText("User has also been awarded the Bug Hunter role!"),
      );
    }

    await ctx.reply({
      flags: MessageFlags.IsComponentsV2 | 64,
      components: comps,
    });
    await updateBugsLeaderboardMessage(ctx.client, ctx.guildId);
    return;
  } else if (subcommand === "remove") {
    const newCount = Math.max(0, dbUser.stats.bugsReported - count);
    await dbUser.updateOne({
      $set: {
        "stats.bugsReported": newCount,
      },
    });

    let roleRemoved = false;
    if (
      newCount < BUG_TRACKER_THRESHOLD &&
      member.roles.cache.has(Bun.env.ROLE_BUG_HUNTER!)
    ) {
      await member.roles.remove(Bun.env.ROLE_BUG_HUNTER!);
      roleRemoved = true;
    }

    const comps: any[] = [
      SimpleText(
        `Bug count decremented for ${member.user.displayName}! Total bugs reported: ${newCount}`,
      ),
    ];
    if (roleRemoved) {
      comps.push(
        new SeparatorBuilder(),
        SimpleText("User has also lost the Bug Hunter role!"),
      );
    }

    await ctx.reply({
      flags: MessageFlags.IsComponentsV2 | 64,
      components: comps,
    });
    await updateBugsLeaderboardMessage(ctx.client, ctx.guildId);
    return;
  }
}
