import { beforeEach, describe, expect, it, mock } from "bun:test";

const findOneAndUpdate = mock();
const create = mock();

mock.module("../../models/autoPublishConfig", () => ({
  AutoPublishConfig: {
    findOneAndUpdate: (...args: unknown[]) => ({
      lean: () => findOneAndUpdate(...args),
    }),
    create: (...args: unknown[]) => create(...args),
  },
}));

const { createAutoPublishConfig, getAutoPublishConfig, updateAutoPublishConfig } =
  await import("./store");

beforeEach(() => {
  findOneAndUpdate.mockReset();
  create.mockReset();
});

describe("auto-publish store", () => {
  it("createAutoPublishConfig caches defaults", async () => {
    create.mockImplementation(async (data: object) => ({ toObject: () => data }));

    await createAutoPublishConfig("chan-1", "user-1");

    expect(getAutoPublishConfig("chan-1")).toMatchObject({
      enabled: true,
      publishOnEveryone: false,
      notes: "",
      triggers: [],
    });
  });

  it("updateAutoPublishConfig returns null and drops cache entry when doc is gone", async () => {
    create.mockImplementation(async (data: object) => ({ toObject: () => data }));
    await createAutoPublishConfig("chan-2", "user-1");
    expect(getAutoPublishConfig("chan-2")).not.toBeNull();

    findOneAndUpdate.mockResolvedValue(null);
    const result = await updateAutoPublishConfig("chan-2", { enabled: false }, "user-1");

    expect(result).toBeNull();
    expect(getAutoPublishConfig("chan-2")).toBeNull();
    expect(findOneAndUpdate.mock.calls[0]![2]).toMatchObject({ upsert: false });
  });
});
