import {
  AutoPublishConfig,
  type AutoPublishConfigData,
} from "../../models/autoPublishConfig";

const cache = new Map<string, AutoPublishConfigData>();

/** Loads all configs into the in-memory cache. Returns the number loaded. */
export async function loadAutoPublishConfigs(): Promise<number> {
  const docs = await AutoPublishConfig.find().lean();
  cache.clear();
  for (const doc of docs) cache.set(doc.channelId, doc);
  return cache.size;
}

export function getAutoPublishConfig(
  channelId: string,
): AutoPublishConfigData | null {
  return cache.get(channelId) ?? null;
}

export async function createAutoPublishConfig(
  channelId: string,
  userId: string,
): Promise<AutoPublishConfigData> {
  const doc = await AutoPublishConfig.create({
    channelId,
    enabled: true,
    publishOnEveryone: false,
    notes: "",
    triggers: [],
    updatedBy: userId,
  });
  const data = doc.toObject();
  cache.set(channelId, data);
  return data;
}

export async function updateAutoPublishConfig(
  channelId: string,
  patch: Partial<
    Pick<AutoPublishConfigData, "enabled" | "publishOnEveryone" | "notes" | "triggers">
  >,
  userId: string,
): Promise<AutoPublishConfigData | null> {
  const doc = await AutoPublishConfig.findOneAndUpdate(
    { channelId },
    { $set: { ...patch, updatedBy: userId } },
    { new: true, upsert: false },
  ).lean();
  if (!doc) {
    cache.delete(channelId);
    return null;
  }
  cache.set(channelId, doc);
  return doc;
}

export async function deleteAutoPublishConfig(
  channelId: string,
): Promise<boolean> {
  const res = await AutoPublishConfig.deleteOne({ channelId });
  cache.delete(channelId);
  return res.deletedCount > 0;
}
