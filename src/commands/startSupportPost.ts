import {
  ActionRowBuilder,
  ApplicationCommandType,
  ButtonBuilder,
  ChannelType,
  Colors,
  ComponentType,
  ContainerBuilder,
  ContextMenuCommandBuilder,
  ContextMenuCommandInteraction,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  SectionBuilder,
  SeparatorBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuInteraction,
  StringSelectMenuOptionBuilder,
  type APIMessageTopLevelComponent,
  type JSONEncodable,
} from "discord.js";
import config from "../config";
import {
  buildErrorMessage,
  buildSuccessMessage,
  SimpleText,
} from "../utils/main";
import {
  ComponentsV2Flags,
  EphemeralFlags,
  EphemeralV2Flags,
} from "../utils/enums";
import { SupportPost } from "../models/supportPosts";
import { addPostReminderJob } from "../utils/agendaHelper";
import { MAX_APPLIED_TAGS } from "../utils/supportTags";

export const data = new ContextMenuCommandBuilder()
  .setType(ApplicationCommandType.Message)
  .setName("Start Support Post")
  .setContexts(0);

export async function run(ctx: ContextMenuCommandInteraction<"cached">) {
  if (!ctx.isMessageContextMenuCommand()) return; // type guard

  if (
    !ctx.member.permissions.has("ManageThreads") &&
    !ctx.member.roles.cache.has(Bun.env.ROLE_THREAD_MANAGER!)
  ) {
    return ctx.reply(
      buildErrorMessage("You don't have permission to use this command."),
    );
  }

  await ctx.deferReply({ flags: EphemeralFlags });

  const forum = await ctx.guild.channels.fetch(config.channels.supportForum);
  if (forum?.type !== ChannelType.GuildForum) return; // type guard

  // "solved" and "wrong channel" describe an outcome, "unresolved" is applied by
  // the bot on creation - none of them are for the staff member to pick here.
  const selectableTags = forum.availableTags.filter(
    ({ id }) =>
      id !== config.supportTags.solved &&
      id !== config.supportTags.wrongChannel &&
      id !== config.supportTags.unresolved,
  );

  if (selectableTags.length === 0) {
    return ctx.editReply(
      buildErrorMessage("The support forum has no selectable tags configured."),
    );
  }

  const reply = await ctx.editReply({
    flags: EphemeralV2Flags,
    components: [
      new ContainerBuilder().addActionRowComponents(
        new ActionRowBuilder<StringSelectMenuBuilder>().setComponents(
          new StringSelectMenuBuilder()
            .setPlaceholder("Select all tags to apply to the support post")
            .setCustomId("~/selectTags")
            .setMinValues(1)
            // Leave a slot free for the "unresolved" tag the bot adds afterwards
            .setMaxValues(Math.min(selectableTags.length, MAX_APPLIED_TAGS - 1))
            .setOptions(
              ...selectableTags.map((t) => {
                const data = new StringSelectMenuOptionBuilder()
                  .setLabel(t.name)
                  .setValue(t.id);
                if (t.emoji) {
                  data.setEmoji({
                    ...t.emoji,
                    id: t.emoji.id ?? undefined,
                    name: t.emoji.name ?? undefined,
                  });
                }
                return data;
              }),
            ),
        ),
      ),
    ],
  });

  let sCtx: StringSelectMenuInteraction;
  try {
    sCtx = await reply.awaitMessageComponent({
      time: 300_000,
      filter: (i) => i.customId === "~/selectTags",
      componentType: ComponentType.StringSelect,
    });
    await sCtx.update({
      flags: EphemeralV2Flags,
      components: [SimpleText("⌛ _Tags selected, creating support post..._")],
    });
  } catch {
    return ctx.deleteReply().catch(() => {}); // ignore if response already deleted
  }

  const message = ctx.targetMessage;
  const author = message.author;

  const comps: JSONEncodable<APIMessageTopLevelComponent>[] = [
    SimpleText(
      `### Support Post for <@${author.id}>\n-# Original Message: ${message.url}`,
    ),
  ];
  const content =
    message.content.length > 2000
      ? [message.content.slice(0, 2000), message.content.slice(2000, 4000)]
      : [message.content || "*No message content*"];

  comps.push(
    new ContainerBuilder()
      .setAccentColor(Colors.Yellow)
      .addTextDisplayComponents(...content.map((c) => SimpleText(c))),
  );
  if (message.attachments.size > 0) {
    const imagesNVideos = message.attachments.filter(
      (a) =>
        a.contentType?.startsWith("image/") ||
        a.contentType?.startsWith("video/"),
    );
    if (imagesNVideos.size > 0) {
      comps.push(
        new MediaGalleryBuilder().addItems(
          ...imagesNVideos.map((a) =>
            new MediaGalleryItemBuilder().setURL(a.url).setDescription(a.name!),
          ),
        ),
      );
    }
  }

  const thread = await forum.threads.create({
    name: `Support - @${author.username}`,
    appliedTags: [...sCtx.values],
    message: {
      flags: ComponentsV2Flags,
      components: comps,
      allowedMentions: {
        users: [author.id],
      },
    },
  });

  await SupportPost.create({
    userId: author.id,
    postId: thread.id,
    tags: sCtx.values,
  });

  await addPostReminderJob(author.id, thread.id);

  await sCtx.editReply({
    flags: EphemeralV2Flags,
    components: [SimpleText("⌛ _Support post created, applying tags..._")],
  });

  await message.reply({
    content: `**A Support post has been created for you, please continue [here](${thread.url})!**`,
    allowedMentions: {
      repliedUser: true,
    },
  });

  const response = await sCtx.editReply({
    flags: EphemeralV2Flags,
    components: [
      new SectionBuilder()
        .addTextDisplayComponents(
          SimpleText(`### Support post created successfully!`),
        )
        .setButtonAccessory((b) =>
          b.setLabel("Go to post").setStyle(5).setURL(thread.url),
        ),
      new SeparatorBuilder().setDivider(false).setSpacing(2),
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setLabel(
            "(Optional) Delete Original Message | Won't affect the support post",
          )
          .setStyle(4)
          .setCustomId("~/deleteOriginal"),
      ),
    ],
  });

  try {
    const bCtx = await response.awaitMessageComponent({
      time: 300_000,
      filter: (i) => i.customId === "~/deleteOriginal",
      componentType: ComponentType.Button,
    });

    await message
      .delete()
      .then(() =>
        bCtx.update(
          buildSuccessMessage("Original message deleted successfully!"),
        ),
      )
      .catch(() =>
        bCtx.update(
          buildErrorMessage("**Failed to delete original message.**", false),
        ),
      );
  } catch (e) {
    await sCtx.deleteReply().catch(() => {}); // ignore if message or reply already deleted
  }
}
