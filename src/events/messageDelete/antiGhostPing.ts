import {
  type Message,
  type PartialMessage,
  Colors,
  SeparatorBuilder,
  ContainerBuilder,
} from "discord.js";
import { ghostPingCache } from "../../caches/ghostPingCache.js";
import { SimpleText } from "../../utils/main.js";
import { ComponentsV2Flags } from "../../utils/enums.js";

export async function antiGhostPing(message: Message | PartialMessage) {
  if (!message.inGuild()) return;

  const data = await ghostPingCache.take(`${message.channelId}:${message.id}`);
  if (!data) return;

  const channel = message.client.channels.cache.get(data.channelId);
  if (!channel?.isSendable()) return;

  await channel.send({
    flags: ComponentsV2Flags,
    allowedMentions: { users: [data.authorId] },
    components: [
      new ContainerBuilder()
        .setAccentColor(Colors.Red)
        .addTextDisplayComponents(
          SimpleText(`### 🗑️ Ghost ping by <@${data.authorId}>:`),
        )
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(
          SimpleText(data.content || "*no text content*"),
        ),
    ],
  } as never);
}
