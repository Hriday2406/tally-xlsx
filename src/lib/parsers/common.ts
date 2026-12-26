const MONTHS = [
  "jan", "feb", "mar", "apr", "may", "jun",
  "jul", "aug", "sep", "oct", "nov", "dec",
];

function utcDate(year: number, month: number, day: number): Date | null {
  const d = new Date(Date.UTC(year < 100 ? 2000 + year : year, month, day));
  return d.getUTCMonth() === month && d.getUTCDate() === day ? d : null;
}

/** Parse "1-Apr-25", "01-APR-2025", or Indian day-first "01/04/2025". */
export function parseTallyDate(raw: string): Date | null {
  const s = raw.trim();
  const named = s.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4}|\d{2})$/);
  if (named) {
    const month = MONTHS.indexOf(named[2].toLowerCase());
    return month === -1 ? null : utcDate(+named[3], month, +named[1]);
  }
  const numeric = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/);
  if (numeric) return utcDate(+numeric[3], +numeric[2] - 1, +numeric[1]);
  return null;
}

export interface AuditPeriod {
  /** Dot notation, e.g. "01.04.2025 to 31.03.2026" */
  label: string;
  from: Date;
  to: Date;
}

/** Find a range such as "1-Apr-25 to 31-Mar-26" in a piece of text. */
export function findAuditPeriod(text: string): AuditPeriod | null {
  const m = text.match(
    /(\d{1,2}[-./][A-Za-z0-9]+[-./]\d{2,4})\s+to\s+(\d{1,2}[-./][A-Za-z0-9]+[-./]\d{2,4})/i,
  );
  const from = m && parseTallyDate(m[1]);
  const to = m && parseTallyDate(m[2]);
  if (!from || !to) return null;
  const dots = (d: Date) =>
    d.toISOString().slice(0, 10).split("-").reverse().join(".");
  return { label: `${dots(from)} to ${dots(to)}`, from, to };
}

const AMOUNT_RE = /^\(?\s*[-+]?\s*[\d,]*\.?\d+\s*\)?\s*(dr|cr)?\.?$/i;

/** True for a non-empty cell that reads as an amount. */
export function isAmount(raw: unknown): boolean {
  if (typeof raw === "number") return true;
  return typeof raw === "string" && AMOUNT_RE.test(raw.trim());
}

/** "dr" or "cr" when the amount carries that suffix. */
export function amountSide(raw: unknown): "dr" | "cr" | null {
  if (typeof raw !== "string") return null;
  const m = raw.trim().match(/[\d)]\s*(dr|cr)\.?$/i);
  return m ? (m[1].toLowerCase() as "dr" | "cr") : null;
}

/** Signed number as written; brackets are negative and Dr/Cr is ignored. */
export function parseAmount(raw: unknown): number {
  if (typeof raw === "number") return raw;
  if (typeof raw !== "string") return 0;
  const s = raw.trim();
  const n = parseFloat(s.replace(/[,()+\s]/g, "")) || 0;
  return /^\(.*\)/.test(s) ? -Math.abs(n) : n;
}

/** Amount with debits positive: a Dr/Cr suffix decides the sign if present. */
export function parseSignedAmount(raw: unknown): number {
  const side = amountSide(raw);
  const n = parseAmount(raw);
  if (!side) return n;
  return side === "cr" ? -Math.abs(n) : Math.abs(n);
}

/** Totals and balances that Tally prints among the vouchers. */
export function isSummaryLabel(raw: unknown): boolean {
  return (
    typeof raw === "string" &&
    /^(?:(?:grand|current|sub|net)[\s-]*total\b.*|total\s*:?|(?:opening|closing)\s+balance\b.*)$/i.test(
      raw.trim(),
    )
  );
}

/** Normalise a header label for case- and whitespace-insensitive comparison. */
export function normLabel(raw: unknown): string {
  return String(raw ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
