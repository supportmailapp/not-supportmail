import { describe, expect, test } from "bun:test";
import { Colors } from "discord.js";
import type { AutoPublishConfigData } from "../../models/autoPublishConfig";
import {
  apId,
  buildDeleteModal,
  buildNotesModal,
  renderAutoPublishMenu,
  renderCreatePrompt,
} from "./menu";

const base: AutoPublishConfigData = {
  channelId: "123",
  enabled: true,
  publishOnEveryone: false,
  notes: "hello",
  triggers: [],
};

function walk(node: any, out: any[] = []): any[] {
  out.push(node);
  for (const c of node.components ?? []) walk(c, out);
  if (node.accessory) walk(node.accessory, out);
  if (node.component) walk(node.component, out);
  return out;
}
const all = (c: { toJSON(): unknown }) => walk(c.toJSON());
const texts = (c: { toJSON(): unknown }) =>
  all(c)
    .filter((n) => n.type === 10)
    .map((n) => n.content as string);

describe("renderAutoPublishMenu", () => {
  test("heading and last editor", () => {
    const t = texts(
      renderAutoPublishMenu({ ...base, updatedBy: "U", updatedAt: new Date() }, []),
    );
    expect(t.some((x) => x.includes("Auto-publish: <#123>"))).toBe(true);
    expect(
      t.some((x) => x.includes("<@U>") && x.includes("<t:") && x.includes(":R>")),
    ).toBe(true);
  });

  test("enabled: green + Disable button", () => {
    const c = renderAutoPublishMenu(base, []);
    expect((c.toJSON() as any).accent_color).toBe(Colors.Green);
    const btn = all(c).find((n) => n.custom_id === apId("toggle", "123"));
    expect(btn.label).toBe("Disable");
  });

  test("disabled: grey + Enable button", () => {
    const c = renderAutoPublishMenu({ ...base, enabled: false }, []);
    expect((c.toJSON() as any).accent_color).toBe(Colors.Grey);
    expect(all(c).find((n) => n.custom_id === apId("toggle", "123")).label).toBe(
      "Enable",
    );
  });

  test("publishOnEveryone toggle button", () => {
    const find = (c: any) =>
      all(c).find((n) => n.custom_id === apId("toggleEveryone", "123"));
    expect(find(renderAutoPublishMenu(base, [])).label).toBe("Turn on");
    expect(
      find(renderAutoPublishMenu({ ...base, publishOnEveryone: true }, [])).label,
    ).toBe("Turn off");
  });

  test("empty notes", () => {
    const t = texts(renderAutoPublishMenu({ ...base, notes: "" }, []));
    expect(t.some((x) => x.includes("-# No notes"))).toBe(true);
  });

  test("mentionable select", () => {
    const triggers = [
      { id: "1", type: "user" as const },
      { id: "2", type: "role" as const },
    ];
    const sel = all(renderAutoPublishMenu({ ...base, triggers }, [])).find(
      (n) => n.custom_id === apId("triggers", "123"),
    );
    expect(sel.min_values).toBe(0);
    expect(sel.max_values).toBe(25);
    expect(sel.default_values).toEqual(triggers);
  });

  test("no triggers mentions every message", () => {
    const t = texts(renderAutoPublishMenu(base, []));
    expect(t.some((x) => x.includes("every message"))).toBe(true);
  });

  test("missing perms warning", () => {
    expect(
      texts(renderAutoPublishMenu(base, ["ManageMessages"])).some((x) =>
        x.includes("⚠️"),
      ),
    ).toBe(true);
    expect(texts(renderAutoPublishMenu(base, [])).some((x) => x.includes("⚠️"))).toBe(
      false,
    );
  });
});

describe("renderCreatePrompt", () => {
  test("text and buttons", () => {
    const c = renderCreatePrompt("123");
    expect(texts(c).some((x) => x.includes("No config yet for this channel"))).toBe(
      true,
    );
    const ids = all(c).map((n) => n.custom_id);
    expect(ids).toContain(apId("create", "123"));
    expect(ids).toContain(apId("discard", "123"));
  });
});

describe("modals", () => {
  test("notes modal", () => {
    const j = buildNotesModal(base).toJSON() as any;
    expect(j.custom_id).toBe(apId("notesModal", "123"));
    expect(j.title).toBe("Auto-publish notes");
    const ti = walk(j).find((n) => n.custom_id === "notes");
    expect(ti.value).toBe("hello");
    expect(ti.required).toBe(false);
    expect(ti.max_length).toBe(1000);
    expect(ti.style).toBe(2);
  });

  test("delete modal", () => {
    const j = buildDeleteModal("123").toJSON() as any;
    expect(j.custom_id).toBe(apId("deleteModal", "123"));
    expect(walk(j).some((n) => n.custom_id === "confirm")).toBe(true);
  });

  test("delete modal title shows channel name, capped at 45 chars", () => {
    const short = buildDeleteModal("123", "news").toJSON() as any;
    expect(short.title).toBe("Delete auto-publish for #news?");
    const long = buildDeleteModal("123", "a".repeat(100)).toJSON() as any;
    expect(long.title.length).toBeLessThanOrEqual(45);
    expect(long.title.startsWith("Delete auto-publish for #aaa")).toBe(true);
  });

  test("delete modal title truncates by code point (no lone surrogate)", () => {
    const j = buildDeleteModal("123", "📢".repeat(40)).toJSON() as any;
    expect(j.title.length).toBeLessThanOrEqual(45);
    expect(j.title).not.toMatch(
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/,
    );
  });
});
