import NodeCache from "@cacheable/node-cache";

const cache = new NodeCache<string[]>({
  stdTTL: 30,
  checkperiod: 15,
  useClones: false,
});

const buildKey = (guildId: string, memberId: string) =>
  `${guildId}:${memberId}` as const;

function setJoinsRoles(guildId: string, memberId: string, roles: string[]) {
  return cache.set(buildKey(guildId, memberId), roles);
}

function getJoinRoles(guildId: string, memberId: string) {
  return cache.get(buildKey(guildId, memberId));
}

function takeJoinRoles(guildId: string, memberId: string) {
  return cache.take(buildKey(guildId, memberId));
}

function hasJoinRoles(guildId: string, memberId: string) {
  return cache.has(buildKey(guildId, memberId));
}

function delJoinRoles(guildId: string, memberId: string) {
  return cache.del(buildKey(guildId, memberId));
}

export default {
  set: setJoinsRoles,
  get: getJoinRoles,
  take: takeJoinRoles,
  has: hasJoinRoles,
  del: delJoinRoles,
};
