import { Schema, model } from "mongoose";
import { decrypt, encrypt, getDbEncryptionKey } from "../utils/crypto";

export interface PrettyJsonData {
  /** Formatted JSON; stored encrypted, plaintext when read from a hydrated doc (never use `.lean()`). */
  json: string;
  createdAt: Date;
}

function requireKey(): Buffer {
  const key = getDbEncryptionKey();
  if (!key) throw new Error("DB_ENCRYPTION_KEY missing or invalid");
  return key;
}

const prettyJsonSchema = new Schema<PrettyJsonData>(
  {
    json: {
      type: String,
      required: true,
      set: (v: string) => encrypt(v, requireKey()),
      get: (v: string) => v && decrypt(v, requireKey()),
    },
    createdAt: { type: Date, default: Date.now, expires: "30d" },
  },
  { toJSON: { getters: true }, toObject: { getters: true } },
);

export const PrettyJson = model<PrettyJsonData>("PrettyJson", prettyJsonSchema, "prettyJsons");
