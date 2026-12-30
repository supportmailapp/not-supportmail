import { expect, test } from "bun:test";
import { Client, type Interaction } from "discord.js";
import { run } from "../../components/appeal.js";

test("a click in an overflow menu reaches the handler and opens the popup", async () => {
  const client = new Client({ intents: [] });
  const received: Interaction[] = [];
  client.on("interactionCreate", (interaction) => received.push(interaction));
  const user = { id: "1", username: "staff", discriminator: "0", avatar: null };

  // As the gateway sends it: discord.js before 14.29.0 dropped this type without a word.
  (client as any).actions.InteractionCreate.handle({
    id: "2",
    application_id: "3",
    type: 3,
    token: "token",
    version: 1,
    user,
    entitlements: [],
    authorizing_integration_owners: {},
    attachment_size_limit: 0,
    message: { id: "4", channel_id: "5", author: user, components: [] },
    data: { id: 3, component_type: 26, custom_id: "appeal/decline?42" },
  });

  const [interaction] = received as any[];
  expect(interaction?.isMessageComponent()).toBe(true);
  const popups: any[] = [];
  interaction.showModal = async (popup: any) => void popups.push(popup);
  await run(interaction);
  expect(popups.map((popup) => popup.toJSON().custom_id)).toEqual([
    "appeal/decline?42",
  ]);
});
