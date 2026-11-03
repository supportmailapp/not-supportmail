import { model, Schema, type Model } from "mongoose";

export type TriggerType = "user" | "role";

export interface AutoPublishTrigger {
  id: string;
  type: TriggerType;
}

export interface AutoPublishConfigData {
  channelId: string;
  enabled: boolean;
  /** Publish messages that mention @everyone or @here, regardless of triggers. */
  publishOnEveryone: boolean;
  notes: string;
  triggers: AutoPublishTrigger[];
  updatedBy?: string;
  updatedAt?: Date;
}

const TriggerSchema = new Schema<AutoPublishTrigger>(
  {
    id: { type: String, required: true },
    type: { type: String, enum: ["user", "role"], required: true },
  },
  { _id: false },
);

export const AutoPublishConfigSchema = new Schema<AutoPublishConfigData>(
  {
    channelId: { type: String, required: true, unique: true },
    enabled: { type: Boolean, default: true },
    publishOnEveryone: { type: Boolean, default: false },
    notes: { type: String, default: "" },
    triggers: { type: [TriggerSchema], default: [] },
    updatedBy: { type: String },
  },
  { timestamps: true },
);

export const AutoPublishConfig: Model<AutoPublishConfigData> =
  model<AutoPublishConfigData>(
    "AutoPublishConfig",
    AutoPublishConfigSchema,
    "autoPublishConfigs",
  );
