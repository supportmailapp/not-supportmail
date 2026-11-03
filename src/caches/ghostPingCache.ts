import { RedisCache } from "./redisCache.js";

interface GhostPingData {
  content: string;
  authorId: string;
  channelId: string;
  guildId: string;
  userMentions: string[];
  roleMentions: string[];
}

const cache = new RedisCache<GhostPingData>({
  namespace: "ghostping",
  ttl: 259200,
});

export const ghostPingCache = {
  get: (key: string) => cache.get(key),
  set: (key: string, value: GhostPingData) => cache.set(key, value),
  take: (key: string) => cache.take(key),
  del: (key: string) => cache.del(key),
};
