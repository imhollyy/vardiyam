/**
 * Pure helpers for overtime-rate percentage input.
 * No side effects, no React imports, fully testable.
 */

export type ParseRateResult =
  | { ok: true; bp: number }
  | { ok: false; error: string };

const RATE_ERROR = '0 ile 500 arasında bir değer gir';

/**
 * Parses a whole-number percent string to basis points.
 * Valid input: 0–500, digits only (no decimal, no sign).
 * "60" → 6000, "500" → 50000, "0" → 0
 * "501" | "-5" | "" | "abc" | "12,5" → error
 */
export function parseRatePercent(text: string): ParseRateResult {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, error: RATE_ERROR };
  if (!/^\d+$/.test(trimmed)) return { ok: false, error: RATE_ERROR };
  const pct = parseInt(trimmed, 10);
  if (pct > 500) return { ok: false, error: RATE_ERROR };
  return { ok: true, bp: pct * 100 };
}

/**
 * Formats basis points to a human-readable display string.
 * Uses Turkish comma as decimal separator.
 * 6000 → "%60 (1,6×)"  |  5000 → "%50 (1,5×)"  |  10000 → "%100 (2×)"
 */
export function formatRate(bp: number): string {
  const pct = Math.round(bp / 100);
  const mult = 1 + bp / 10000;
  return `%${pct} (${formatMultiplier(mult)}×)`;
}

/** Returns true if bp is one of the given preset values. */
export function isPresetRate(bp: number, presets: readonly number[]): boolean {
  return presets.includes(bp);
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function formatMultiplier(mult: number): string {
  if (Number.isInteger(mult)) return String(mult);
  const rounded = Math.round(mult * 100) / 100;
  const [intPart, decPart = ''] = rounded.toFixed(2).split('.') as [string, string];
  const trimmed = decPart.replace(/0+$/, '');
  return trimmed ? `${intPart},${trimmed}` : intPart;
}
