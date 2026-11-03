import { model, Schema } from "mongoose";

export interface DBBugLeaderboardMessage {
  guildId: string;
  channelId: string;
  messageId: string;
}

export const BugLeaderboardMessageSchema = new Schema<DBBugLeaderboardMessage>({
  guildId: { type: String, required: true, unique: true },
  channelId: { type: String, required: true },
  messageId: { type: String, required: true },
});

export const DBBugLeaderboardMessage = model<DBBugLeaderboardMessage>(
  "BugLeaderboardMessage",
  BugLeaderboardMessageSchema,
  "bugLeaderboardMessages",
);
