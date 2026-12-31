import { describe, expect, test } from "bun:test";
import { buildFailure, buildPopup } from "./texts.js";
import { type Locale, userLocale, userTexts } from "./userTexts.js";

const LOCALES: Locale[] = [
  "en",
  "de",
  "fr",
  "es",
  "pt",
  "ru",
  "ja",
  "zh",
  "hi",
];

const popup = (...args: Parameters<typeof buildPopup>) =>
  JSON.parse(JSON.stringify(buildPopup(...args)));

test.each([
  ["es-419", "es"],
  ["es-ES", "es"],
  ["pt-BR", "pt"],
  ["zh-TW", "zh"],
  ["ja", "ja"],
  ["nl", "en"],
] as const)("userLocale maps %s to %s", (discord, locale) => {
  expect(userLocale(discord)).toBe(locale);
});

test("user-reply popup is German for de", () => {
  const modal = popup("appeal/user-reply?42", "user-reply", 42, "de");
  expect(modal.title).toBe("Einspruch #42");
  expect(modal.components[0]).toMatchObject({
    label: "Deine Nachricht",
    description: "Das Team liest sie in deinem Einspruch.",
  });
});

test.each(["reply", "approve", "decline"] as const)(
  "staff popups stay English for de",
  (action) => {
    const id = `appeal/${action}?42`;
    expect(popup(id, action, 42, "de")).toEqual(popup(id, action, 42));
  },
);

test("every title fits 45 characters and every hint 100, for appeal id 999999999999999", () => {
  for (const locale of LOCALES) {
    const { title, label, hint } = userTexts(locale);
    expect(title(999999999999999).length).toBeLessThanOrEqual(45);
    expect(label.length).toBeLessThanOrEqual(45);
    expect(hint.length).toBeLessThanOrEqual(100);
  }
});

describe("the text given back", () => {
  test("has a heading in the given language", () => {
    const failure = JSON.stringify(buildFailure("x", "typed", null, "de"));
    expect(failure).toContain("-# Deine Nachricht:");
  });

  test("has an English heading without one", () => {
    const failure = JSON.stringify(buildFailure("x", "typed", null));
    expect(failure).toContain("-# Your message:");
  });
});
