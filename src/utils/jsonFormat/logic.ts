import { jsonrepair } from "jsonrepair";

type Range = [start: number, end: number];

/** Spans of at most this length without a newline are treated as chat, not JSON. */
const MIN_SINGLE_LINE_LENGTH = 50;

/** Index ranges of fenced code blocks and inline code. Text is not modified. */
function findCodeRegions(content: string): Range[] {
  const regions: Range[] = [];
  for (const m of content.matchAll(/```[\s\S]*?```/g)) {
    regions.push([m.index, m.index + m[0].length]);
  }
  for (const m of content.matchAll(/`[^`\n]+`/g)) {
    if (!isInRegions(m.index, regions)) regions.push([m.index, m.index + m[0].length]);
  }
  return regions;
}

function isInRegions(index: number, regions: Range[]): boolean {
  return regions.some(([start, end]) => index >= start && index < end);
}

/** Exclusive end index of the bracket matching the one at `start`, or content end if unmatched. */
function findSpanEnd(content: string, start: number): number {
  const stack: string[] = [];
  let inString = false;
  for (let i = start; i < content.length; i++) {
    const ch = content[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") stack.push("}");
    else if (ch === "[") stack.push("]");
    else if ((ch === "}" || ch === "]") && stack[stack.length - 1] === ch) {
      stack.pop();
      if (stack.length === 0) return i + 1;
    }
  }
  return content.length;
}

function isParseable(span: string): boolean {
  try {
    JSON.parse(span);
    return true;
  } catch {
    return false;
  }
}

/** Returns the repaired value if the span qualifies as a JSON object or array. */
function tryFormat(span: string): string | null {
  if (!span.includes("\n") && span.length <= MIN_SINGLE_LINE_LENGTH) return null;
  if (!isParseable(span) && !/"(?:[^"\\]|\\.)*"\s*:/.test(span)) return null;
  try {
    const value: unknown = JSON.parse(jsonrepair(span));
    if (value === null || typeof value !== "object") return null;
    return JSON.stringify(value, null, 2);
  } catch {
    return null;
  }
}

/**
 * Finds the first raw (not code-wrapped) JSON object/array in a message,
 * repairs it and returns it pretty-printed. Returns null if none qualifies.
 */
export function extractFormattedJson(content: string): string | null {
  const regions = findCodeRegions(content);
  for (let start = 0; start < content.length; start++) {
    const ch = content[start];
    if (ch !== "{" && ch !== "[") continue;
    if (isInRegions(start, regions)) continue;
    const span = content.slice(start, findSpanEnd(content, start)).trim();
    const formatted = tryFormat(span);
    if (formatted !== null) return formatted;
  }
  return null;
}
