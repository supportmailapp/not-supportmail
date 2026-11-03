import { client } from "../../client.js";
import * as Sentry from "@sentry/bun";
import { buildVoteMessage } from "../../utils/voteConfig.js";

// Daily, at UTC+1 09:00 (08:00 UTC, see agenda.ts)

export async function voteReminder() {
  const channel = await client.channels
    .fetch("1109806977296642118") // bot commands channel
    .catch(() => null);
  if (!channel?.isSendable()) {
    Sentry.captureMessage("Daily Cron: Channel not found or not sendable");
    return;
  }

  await channel
    .send(await buildVoteMessage()).catch((err) =>
    Sentry.captureException(err, {
      level: "error",
      extra: { context: "Daily Cron: Sending vote message failed" },
    }),
  );
}
