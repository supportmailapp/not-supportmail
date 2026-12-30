import { afterEach, expect, spyOn, test } from "bun:test";
import { REST } from "@discordjs/rest";
import path from "node:path";
import { deployCommands } from "./commandHelper.js";

const put = spyOn(REST.prototype, "put");
afterEach(() => put.mockReset());

test("every command is for servers only, not for a user install", async () => {
  put.mockResolvedValue([]);

  const deployed = await deployCommands(
    path.join(import.meta.dir, "../commands"),
    {
      appId: "1",
      appToken: "token",
      fileExtension: ".ts",
      logs: false,
    },
  );

  expect(deployed).toBe(true);
  // What goes over the wire: the builders only become plain objects there.
  const body = JSON.parse(JSON.stringify(put.mock.calls[0]![1]!.body));
  expect(body.length).toBeGreaterThan(10);
  for (const command of body) {
    expect(command).toMatchObject({
      name: expect.any(String),
      integration_types: [0],
    });
  }
});
