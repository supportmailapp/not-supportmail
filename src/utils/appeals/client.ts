import * as Sentry from "@sentry/bun";
import { importSigningKey, signRequest } from "@supportmailapp/shared/signing";
import type {
  HelperInteraction,
  HelperResponse,
} from "@supportmailapp/shared/types";

const PATH = "/api/discord";
/** An approval while the bot's API is down takes `appeals` more than 20 seconds. */
const TIMEOUT_MS = 30_000;

/**
 * Reports a failure by its code only.
 *
 * Capturing the error itself would be the obvious way, but a `DiscordAPIError` carries the request
 * body, and so what someone wrote. Sentry is a fine listener, just not for other people's mail.
 */
export function reportFailure(step: string, error: unknown): void {
  const { code, name } = (error ?? {}) as { code?: unknown; name?: unknown };
  const message = `Appeal relay failed: ${step} (${code || name || typeof error})`;
  console.error(message);
  Sentry.captureException(new Error(message));
}

const failure = (error: string): HelperResponse => ({ ok: false, error });

function readResponse(value: unknown): HelperResponse | null {
  const { ok, message, error } = (value ?? {}) as Record<string, unknown>;
  if (ok === true && typeof message === "string") return { ok, message };
  if (ok === false && typeof error === "string") return { ok, error };
  return null;
}

/** Brings what someone did in Discord to `appeals`. Never throws. */
export async function sendToAppeals(
  interaction: HelperInteraction,
): Promise<HelperResponse> {
  const { APPEALS_URL, APPEALS_SIGNING_KEY } = Bun.env;
  if (!APPEALS_URL || !APPEALS_SIGNING_KEY) {
    reportFailure("config", { name: "missing" });
    return failure("Appeals cannot be reached from here right now.");
  }

  let step = "signature";
  try {
    const url = new URL(PATH, APPEALS_URL);
    const body = JSON.stringify(interaction);
    const key = await importSigningKey(APPEALS_SIGNING_KEY);
    const signature = await signRequest(key, {
      method: "POST",
      path: url.pathname,
      body,
    });

    step = "request";
    const response = await fetch(url, {
      method: "POST",
      body,
      headers: { "Content-Type": "application/json", ...signature },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const answer = readResponse(await response.json().catch(() => null));
    if (!response.ok || !answer) {
      reportFailure("answer", { code: response.status });
    }
    if (answer) return answer;
  } catch (error) {
    reportFailure(step, error);
    if (step === "signature") {
      return failure("Appeals cannot be reached from here right now.");
    }
  }
  return failure(
    "There was no usable answer. It may have arrived anyway, so please check the appeal before you try again.",
  );
}
