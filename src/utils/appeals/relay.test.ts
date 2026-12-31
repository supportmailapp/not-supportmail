import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  spyOn,
  test,
} from "bun:test";
import * as Sentry from "@sentry/bun";
import { importVerifyKey, verifyRequest } from "@supportmailapp/shared/signing";
import type { HelperInteraction } from "@supportmailapp/shared/types";
import { prefix, run } from "../../components/appeal.js";
import { parseCustomId } from "../main.js";
import { sendToAppeals } from "./client.js";
import { parseAppealId } from "./texts.js";

const TEXT = "Hello **you** <@1> @everyone\nsecond line 🎉";
const NOTE = "NOTE-MARKER known from before";

let verifyKey: CryptoKey;
const events: unknown[] = [];

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const base64 = async (format: "pkcs8" | "spki", key: CryptoKey) =>
    Buffer.from(await crypto.subtle.exportKey(format, key)).toString("base64");
  Bun.env.APPEALS_SIGNING_KEY = await base64("pkcs8", pair.privateKey);
  Bun.env.APPEALS_URL = "https://appeals.invalid";
  verifyKey = await importVerifyKey(await base64("spki", pair.publicKey));
  Sentry.init({
    dsn: "https://key@sentry.invalid/1",
    defaultIntegrations: false,
    beforeSend: (event) => {
      events.push(event);
      return null;
    },
  });
});

const fetching = spyOn(globalThis, "fetch");
const logged = spyOn(console, "error");
beforeEach(() => {
  events.length = 0;
  logged.mockReset().mockImplementation(() => {});
});
afterEach(() => void fetching.mockReset());

const answers = (body: unknown, status = 200) =>
  fetching.mockImplementation((async () =>
    Response.json(body, { status })) as unknown as typeof fetch);
const fails = (error: Error) =>
  fetching.mockImplementation((async () => {
    throw error;
  }) as unknown as typeof fetch);
const sent = () =>
  fetching.mock.calls.map(
    ([, init]) => JSON.parse(String(init!.body)) as HelperInteraction,
  );

const json = (value: unknown) => JSON.parse(JSON.stringify(value));
/** Every text of a message, in order. */
function texts(message: any): string {
  const all = (nodes: any[]): string[] =>
    nodes.flatMap((node) => [
      ...(node.content ? [node.content] : []),
      ...all(node.components ?? []),
    ]);
  return all(json(message.components)).join("\n");
}

function fake(customId: string, fields?: Record<string, string>) {
  const log: string[] = [];
  const posted: any[] = [];
  const ctx = {
    id: "111",
    customId,
    user: { id: "222" },
    locale: "de",
    channelId: "333",
    channel: {
      isSendable: () => true,
      send: async (message: any) => {
        log.push("note");
        posted.push(message);
        return { delete: async () => void log.push("note deleted") };
      },
    },
    isModalSubmit: () => fields !== undefined,
    fields: { getTextInputValue: (name: string) => fields![name] },
    showModal: async (modal: any) => {
      log.push("modal");
      ctx.modal = json(modal);
    },
    deferReply: async (options: any) => {
      log.push("defer");
      ctx.deferred = options;
    },
    reply: async (message: any) => {
      log.push("reply");
      ctx.answer = message;
    },
    editReply: async (message: any) => {
      log.push("answer");
      ctx.answer = message;
    },
    modal: undefined as any,
    deferred: undefined as any,
    answer: undefined as any,
  };
  return { ctx, log, posted, run: () => run(ctx as any) };
}

describe("custom IDs", () => {
  test.each([
    ["appeal/reply?42", "reply"],
    ["appeal/approve?42", "approve"],
    ["appeal/decline?42", "decline"],
    ["appeal/retry?42", "retry"],
    ["appeal/user-reply?42", "user-reply"],
  ] as const)("%s is routed here and gives action and appeal", (id, action) => {
    expect(parseCustomId(id, true)).toBe(prefix);
    expect(parseAppealId(id)).toEqual({ action, appealId: 42 });
  });

  test.each([
    "appeal/reply?abc",
    "appeal/reply?4x",
    "appeal/reply?0",
    "appeal/reply?-1",
    "appeal/reply?1.5",
    "appeal/reply?99999999999999999999",
    "appeal/reply?",
    "appeal/reply",
    "appeal/purge?42",
    "appeal/constructor?42",
    "appeal?42",
  ])("%s is refused", async (id) => {
    expect(parseAppealId(id)).toBeNull();
    const { log, run } = fake(id);
    await run();
    expect(log).toEqual(["reply"]);
    expect(fetching).not.toHaveBeenCalled();
  });
});

describe("a button", () => {
  test.each([
    ["reply", ["message"]],
    ["user-reply", ["message"]],
    ["approve", ["message", "note"]],
    ["decline", ["message", "note"]],
  ])("%s opens its popup without asking appeals", async (action, names) => {
    const { ctx, log, run } = fake(`appeal/${action}?42`);
    await run();

    expect(log).toEqual(["modal"]);
    expect(fetching).not.toHaveBeenCalled();
    expect(ctx.modal.custom_id).toBe(`appeal/${action}?42`);
    expect(ctx.modal.title.length).toBeLessThanOrEqual(45);
    const inputs = ctx.modal.components.map((label: any) => label.component);
    expect(inputs.map((input: any) => input.custom_id)).toEqual(names);
    expect(inputs[0]).toMatchObject({ required: true, max_length: 2000 });
    if (names[1])
      expect(inputs[1]).toMatchObject({ required: false, max_length: 1000 });
  });

  test("retry asks at once, without a text", async () => {
    answers({ ok: true, message: "Lifted." });
    const { ctx, log, run } = fake("appeal/retry?42");
    await run();

    expect(log).toEqual(["defer", "answer"]);
    expect(sent()).toEqual([
      {
        interactionId: "111",
        action: "retry",
        appealId: 42,
        userId: "222",
        text: null,
      },
    ]);
    expect(texts(ctx.answer)).toContain("Lifted.");
  });
});

describe("a sent popup", () => {
  test("goes to appeals after a hidden reply was announced", async () => {
    answers({ ok: true, message: "On its way." });
    const { ctx, log, run } = fake("appeal/reply?42", { message: TEXT });
    await run();

    expect(log).toEqual(["defer", "answer"]);
    // Discord allows no other flag here, the one for Components V2 comes with the edit.
    expect(ctx.deferred.flags).toBe(64);
    expect(sent()).toEqual([
      {
        interactionId: "111",
        action: "reply",
        appealId: 42,
        userId: "222",
        text: TEXT,
      },
    ]);
    expect(texts(ctx.answer)).toContain("On its way.");
    expect(ctx.answer.allowedMentions).toEqual({ parse: [] });
  });

  test("posts the Journal note before the decision and never sends it", async () => {
    const { log, posted, run } = fake("appeal/decline?42", {
      message: TEXT,
      note: NOTE,
    });
    fetching.mockImplementation((async () => {
      log.push("appeals");
      return Response.json({ ok: true, message: "Declined." });
    }) as unknown as typeof fetch);
    await run();

    expect(log).toEqual(["defer", "note", "appeals", "answer"]);
    expect(texts(posted[0])).toContain(NOTE);
    expect(texts(posted[0])).toContain("<@222>");
    expect(posted[0].allowedMentions).toEqual({ parse: [] });
    expect(JSON.stringify(sent())).not.toContain("NOTE-MARKER");
  });

  test.each(["", "  \n"])("posts no blank note", async (note) => {
    answers({ ok: true, message: "Approved." });
    const { log, run } = fake("appeal/approve?42", { message: TEXT, note });
    await run();
    expect(log).toEqual(["defer", "answer"]);
  });

  test.each([
    ["a refusal", () => answers({ ok: false, error: "It is closed." })],
    [
      "a rejected request",
      () => answers({ ok: false, error: "Not verified." }, 401),
    ],
    ["an internal error", () => answers({ message: "Internal Error" }, 500)],
    [
      "an answer that is no JSON",
      () => void fetching.mockResolvedValue(new Response("<html>")),
    ],
    [
      "a timeout",
      () => fails(new DOMException(`late ${TEXT}`, "TimeoutError")),
    ],
    ["a network error", () => fails(new Error(`cannot send ${TEXT}`))],
  ])(
    "%s gives the whole text back and removes the note",
    async (_, prepare) => {
      prepare();
      const { ctx, log, run } = fake("appeal/approve?42", {
        message: TEXT,
        note: NOTE,
      });
      await run();

      expect(log).toEqual(["defer", "note", "note deleted", "answer"]);
      expect(texts(ctx.answer)).toContain(TEXT);
      expect(texts(ctx.answer)).toContain(NOTE);
      expect(ctx.answer.allowedMentions).toEqual({ parse: [] });
    },
  );

  test("the longest texts and error fit into one message", async () => {
    answers({ ok: false, error: "e".repeat(3000) });
    const message = "m".repeat(2000);
    const note = "n".repeat(1000);
    const { ctx, run } = fake("appeal/approve?42", { message, note });
    await run();

    expect(texts(ctx.answer)).toContain(message);
    expect(texts(ctx.answer)).toContain(note);
    expect(texts(ctx.answer).length).toBeLessThanOrEqual(4000);
  });

  test("the longest texts out of emoji come back completely", async () => {
    answers({ ok: false, error: "It is too long." });
    const { ctx, run } = fake("appeal/approve?42", {
      message: "🎉".repeat(2000),
      note: "🎈".repeat(1000),
    });
    await run();

    expect(texts(ctx.answer).match(/🎉/gu)).toHaveLength(2000);
    expect(texts(ctx.answer).match(/🎈/gu)).toHaveLength(1000);
  });

  test("a text with a code fence comes back unchanged too", async () => {
    answers({ ok: false, error: "It is closed." });
    const message = "look:\n```js\ncode()\n```";
    const { ctx, run } = fake("appeal/reply?42", { message });
    await run();
    expect(texts(ctx.answer)).toContain(message);
  });

  test("decides nothing when the note cannot be posted", async () => {
    const { ctx, log, run } = fake("appeal/approve?42", {
      message: TEXT,
      note: NOTE,
    });
    ctx.channel.send = async () => {
      throw new Error(`Missing Permissions ${NOTE}`);
    };
    await run();

    expect(fetching).not.toHaveBeenCalled();
    expect(log).toEqual(["defer", "answer"]);
    expect(texts(ctx.answer)).toContain(TEXT);
    expect(texts(ctx.answer)).toContain(NOTE);
  });

  test("says so when the note could not be removed", async () => {
    answers({ ok: false, error: "It is closed." });
    const { ctx, run } = fake("appeal/approve?42", {
      message: TEXT,
      note: NOTE,
    });
    ctx.channel.send = async () => ({
      delete: async () => {
        throw new Error("archived");
      },
    });
    await run();
    expect(texts(ctx.answer)).toContain("could not be removed");
  });
});

describe("an appellant", () => {
  test("gets the popup in their language", async () => {
    const { ctx, run } = fake("appeal/user-reply?42");
    await run();
    expect(ctx.modal.title).toBe("Einspruch #42");
  });

  test("staff get theirs in English", async () => {
    const { ctx, run } = fake("appeal/reply?42");
    await run();
    expect(ctx.modal.title).toBe("Reply to appeal #42");
  });

  test.each([
    ["appeal/user-reply?x", "Diese Schaltfl\u00e4che funktioniert nicht mehr."],
    ["appeal/reply?x", "This button no longer works."],
  ])("pressing the dead button %s is told so", async (id, expected) => {
    const { ctx, run } = fake(id);
    await run();
    expect(texts(ctx.answer)).toContain(expected);
  });

  test("gets the error and the heading in their language", async () => {
    fails(new Error("down"));
    const { ctx, run } = fake("appeal/user-reply?42", { message: TEXT });
    await run();
    expect(texts(ctx.answer)).toContain("Es kam keine brauchbare Antwort.");
    expect(texts(ctx.answer)).toContain("-# Deine Nachricht:");
    expect(texts(ctx.answer)).toContain(TEXT);
  });

  test("is told in their language that appeals is not configured", async () => {
    const url = Bun.env.APPEALS_URL;
    delete Bun.env.APPEALS_URL;
    try {
      const { ctx, run } = fake("appeal/user-reply?42", { message: TEXT });
      await run();
      expect(texts(ctx.answer)).toContain(
        "Einspr\u00fcche sind von hier aus gerade nicht erreichbar.",
      );
    } finally {
      Bun.env.APPEALS_URL = url;
    }
  });
});

test("nothing typed reaches Sentry or the log", async () => {
  fails(new Error(`cannot send ${TEXT}`));
  const { ctx, run } = fake("appeal/approve?42", { message: TEXT, note: NOTE });
  ctx.editReply = async () => {
    throw Object.assign(new Error(`Invalid Form Body ${TEXT}`), {
      code: 50035,
      requestBody: { json: TEXT },
    });
  };
  // Must not throw either: the router would hand the error to Sentry as it is.
  await run();

  expect(events).toHaveLength(2);
  const all = JSON.stringify([
    events,
    logged.mock.calls.map((call) => call.map(String)),
  ]);
  expect(all).toContain("50035");
  expect(all).not.toMatch(/Hello|second line|NOTE-MARKER/);
});

describe("sendToAppeals", () => {
  const interaction: HelperInteraction = {
    interactionId: "1",
    action: "reply",
    appealId: 42,
    userId: "2",
    text: TEXT,
  };

  test("signs what it sends, as JSON", async () => {
    answers({ ok: true, message: "Done." });
    expect(await sendToAppeals(interaction)).toEqual({
      ok: true,
      message: "Done.",
    });

    const [url, init] = fetching.mock.calls[0]!;
    expect(String(url)).toBe("https://appeals.invalid/api/discord");
    const headers = new Headers(init!.headers);
    // Without it, SvelteKit takes the call for a form of another site.
    expect(headers.get("content-type")).toBe("application/json");
    const request = {
      method: init!.method!,
      path: "/api/discord",
      body: String(init!.body),
      headers,
    };
    expect(await verifyRequest(verifyKey, request, async () => true)).toEqual({
      ok: true,
    });
  });

  test("answers with an error while it is not configured", async () => {
    const url = Bun.env.APPEALS_URL;
    delete Bun.env.APPEALS_URL;
    try {
      expect(await sendToAppeals(interaction)).toEqual({
        ok: false,
        error: expect.any(String),
      });
      expect(fetching).not.toHaveBeenCalled();
    } finally {
      Bun.env.APPEALS_URL = url;
    }
  });
});
