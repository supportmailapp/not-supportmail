const UNITS = ["days", "hours", "minutes", "seconds", "milliseconds"] as const;
type Unit = (typeof UNITS)[number];

interface FormatDurationOptions {
  /** BCP 47 locale tag. Defaults to `"en"`. */
  locale?: string;
  /** Only show this many of the largest non-zero units; the smallest shown unit is rounded. */
  largest?: number;
  /** Smallest unit ever shown. Defaults to `"seconds"`. */
  smallestUnit?: Unit;
  style?: Intl.DurationFormatOptions["style"];
}

/**
 * Formats a millisecond duration as localized text via `Temporal.Duration#toLocaleString`.
 * Days are the largest unit (weeks/months/years need a calendar reference).
 */
export function formatDuration(
  ms: number,
  opts: FormatDurationOptions = {},
): string {
  const {
    locale = "en",
    largest,
    smallestUnit = "seconds",
    style = "long",
  } = opts;
  const minIndex = UNITS.indexOf(smallestUnit);

  let duration = Temporal.Duration.from({ milliseconds: Math.round(ms) }).round(
    {
      largestUnit: "days",
      smallestUnit,
    },
  );

  if (largest !== undefined && largest > 0) {
    const firstNonZero = UNITS.findIndex((unit) => duration[unit] !== 0);
    if (firstNonZero !== -1) {
      const cutoff = UNITS[Math.min(firstNonZero + largest - 1, minIndex)]!;
      duration = duration.round({ largestUnit: "days", smallestUnit: cutoff });
    }
  }

  if (duration.blank) {
    return Temporal.Duration.from({ [smallestUnit]: 0 }).toLocaleString(
      locale,
      {
        style,
        [`${smallestUnit}Display`]: "always",
      },
    );
  }

  return duration.toLocaleString(locale, { style });
}
