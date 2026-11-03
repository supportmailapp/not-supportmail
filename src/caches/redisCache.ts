import NodeCache from "@cacheable/node-cache";
import { redis } from "bun";
import config from "../config.js";

export interface RedisCacheOptions {
  /** Key namespace prefix, e.g. `"awaitres"` → keys stored as `awaitres:<key>`. */
  namespace: string;
  /** Default TTL in seconds, applied to every `set` unless overridden. */
  ttl: number;
}

/**
 * Typed key/value cache that survives bot restarts.
 *
 * - **Dev**: backed by node-cache (in-process, zero deps).
 * - **Prod**: backed by Bun's Redis client pointing at the local Valkey server.
 *   Values are JSON-serialized, so only plain data is supported (no class instances).
 */
export class RedisCache<T> {
  private readonly namespace: string;
  private readonly ttl: number;
  private readonly devCache?: NodeCache<T>;

  constructor({ namespace, ttl }: RedisCacheOptions) {
    this.namespace = namespace;
    this.ttl = ttl;
    if (config.isDev) {
      this.devCache = new NodeCache<T>({
        stdTTL: ttl,
        checkperiod: Math.max(1, Math.floor(ttl / 10)),
      });
    }
  }

  private buildKey(key: string): string {
    return `${this.namespace}:${key}`;
  }

  async get(key: string): Promise<T | undefined> {
    if (this.devCache) return this.devCache.get(this.buildKey(key));
    const raw = await redis.get(this.buildKey(key));
    return raw ? (JSON.parse(raw) as T) : undefined;
  }

  async set(key: string, value: T, ttl: number = this.ttl): Promise<void> {
    if (this.devCache) {
      this.devCache.set(this.buildKey(key), value, ttl);
      return;
    }
    await redis.set(
      this.buildKey(key),
      JSON.stringify(value),
      "EX",
      String(ttl),
    );
  }

  /** Atomically reads and deletes the entry. */
  async take(key: string): Promise<T | undefined> {
    if (this.devCache) return this.devCache.take(this.buildKey(key));
    const raw = (await redis.send("GETDEL", [this.buildKey(key)])) as
      string | null;
    return raw ? (JSON.parse(raw) as T) : undefined;
  }

  async del(key: string): Promise<void> {
    if (this.devCache) {
      this.devCache.del(this.buildKey(key));
      return;
    }
    await redis.del(this.buildKey(key));
  }
}
