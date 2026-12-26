import type { TallyRow, ParseResult } from "./types";
import {
  findAuditPeriod,
  isSummaryLabel,
  normLabel,
  parseSignedAmount,
  parseTallyDate,
  plural,
} from "./common";

/**
 * A single column slot derived from the header row.
 * `width` is the TD pixel width Tally uses to identify this column in data rows.
 * `name` is a stable semantic name used by the row mapper.
 */
interface ColumnSlot {
  width: number;
  name: string;
  label: string;
}

/** Fallback sequence for the original Legal & Professional Exp. ledger. */
const FALLBACK_SEQUENCE: ColumnSlot[] = [
  { width: 77, name: "Date", label: "Date" },
  { width: 275, name: "Particulars", label: "Particulars" },
  { width: 80, name: "W80_1", label: "Buyer/Supplier" },
  { width: 80, name: "W80_2", label: "Voucher Type" },
  { width: 80, name: "W80_3", label: "Voucher No." },
  { width: 220, name: "Narration", label: "Narration" },
  { width: 60, name: "Value", label: "Value" },
  { width: 98, name: "GrossTotal", label: "Gross Total" },
  { width: 102, name: "Legal", label: "Legal & Professional Exp." },
  { width: 93, name: "ExpPayable", label: "Expenses Payable" },
  { width: 71, name: "FillingFees", label: "Filling Fees" },
  { width: 76, name: "W76", label: "IGST" },
  { width: 76, name: "W76_2", label: "CGST" },
  { width: 76, name: "W76_3", label: "SGST" },
  { width: 71, name: "PrintingStationery", label: "Printing & Stationery" },
  { width: 71, name: "PostageCourier", label: "Postage & Courier" },
  { width: 60, name: "MiscExp", label: "Misc Exp" },
  { width: 93, name: "PrepaidExpenses", label: "Prepaid Expenses" },
  { width: 93, name: "ListingFees", label: "Listing Fees" },
  { width: 76, name: "TDS", label: "TDS Professional U/s 194-J" },
];

/** Parse a TD width attribute value to integer */
function tdWidth(td: Element): number {
  const w = td.getAttribute("width");
  return w ? parseInt(w, 10) : 0;
}

/**
 * Find the header TR of the data table: the TR whose combined TD text contains
 * the structural labels "Date", "Particulars", and "Narration".
 * Returns the TR element or null.
 */
function findHeaderRow(doc: Document): Element | null {
  const isHeader = (tr: Element) => {
    const tds = Array.from(tr.querySelectorAll("td"));
    if (tds.length < 5) return false;
    const combined = tds.map((td) => normLabel(td.textContent)).join("|");
    return ["date", "particulars", "narration"].every((l) =>
      combined.includes(l),
    );
  };
  // A layout row can wrap the whole table, so take the innermost match.
  let found = Array.from(doc.querySelectorAll("tr")).find(isHeader) ?? null;
  while (found) {
    const inner = Array.from(found.querySelectorAll("tr")).find(isHeader);
    if (!inner) break;
    found = inner;
  }
  return found;
}

/**
 * Build the ordered column sequence from the header TR.
 * Spacer TDs (width 4, 5, or no label) are skipped.
 *
 * Semantic naming:
 *  - "Date" / "Particulars" / "Narration" / "Value" / "Gross Total" → fixed names
 *  - "Buyer/Supplier" / "Voucher Type" / "Voucher No." (all width 80) → W80_1/2/3
 *    (resolved later by content heuristic for journal entries)
 *  - The FIRST labeled column after "Gross Total" → "Legal" (main ledger amount)
 *  - Any label containing "TDS" → "TDS" (first match wins)
 *  - Other labeled columns → Col{index} (kept for positional alignment only)
 */
function buildSequenceFromHeader(headerTr: Element): ColumnSlot[] {
  const tds = Array.from(headerTr.querySelectorAll("td"));
  const slots: ColumnSlot[] = [];
  let w80Count = 0;
  let seenGrossTotal = false;
  let legalAssigned = false;
  let tdsAssigned = false;
  let unlabeledCount = 0;

  for (const td of tds) {
    const width = tdWidth(td);
    const label = (td.textContent ?? "").replace(/\u00a0/g, " ").trim();
    const normalized = normLabel(label);

    // Skip spacer TDs: small widths carrying only &nbsp; / empty
    if (!label || !width) continue;
    if (width <= 5) continue;

    let name: string;
    if (normalized === "date") {
      name = "Date";
    } else if (normalized === "particulars") {
      name = "Particulars";
    } else if (normalized === "narration") {
      name = "Narration";
    } else if (normalized === "value") {
      name = "Value";
    } else if (normalized === "gross total") {
      name = "GrossTotal";
      seenGrossTotal = true;
    } else if (
      normalized === "buyer/supplier" ||
      normalized === "voucher type" ||
      normalized === "voucher no." ||
      normalized === "voucher no"
    ) {
      w80Count += 1;
      name = `W80_${w80Count}`;
    } else if (!tdsAssigned && /\btds\b/i.test(label)) {
      name = "TDS";
      tdsAssigned = true;
    } else if (seenGrossTotal && !legalAssigned) {
      // First non-structural ledger column after Gross Total is the main ledger.
      name = "Legal";
      legalAssigned = true;
    } else {
      unlabeledCount += 1;
      name = `Col${unlabeledCount}`;
    }

    slots.push({ width, name, label });
  }

  return slots;
}

/**
 * Sequential width matching algorithm.
 * Walk TDs left-to-right, consuming the first remaining column in the sequence
 * whose width matches. This handles Tally's omission of zero-value cells.
 */
function matchColumns(
  tds: Element[],
  sequence: ColumnSlot[],
  knownWidths: Set<number>,
): Record<string, string> {
  const result: Record<string, string> = {};
  let seqIdx = 0;

  for (const td of tds) {
    const w = tdWidth(td);
    // Skip spacer/layout TDs (Width=4, Width=5, Width=1297, etc.) that carry no data.
    // Without this guard, seqIdx gets exhausted on the first spacer and all real columns are missed.
    if (!knownWidths.has(w)) continue;
    const text = td.textContent?.trim() ?? "";

    // Find next column in sequence with matching width
    while (seqIdx < sequence.length) {
      if (sequence[seqIdx].width === w) {
        result[sequence[seqIdx].name] = text;
        seqIdx++;
        break;
      }
      seqIdx++;
    }
  }

  return result;
}

/**
 * Read voucher type and number. When every voucher column has a cell, the
 * header labels say which is which. Tally omits Buyer/Supplier for some
 * entries; then a value containing a digit is taken as the number.
 */
function resolveVoucher(
  cols: Record<string, string>,
  sequence: ColumnSlot[],
): { voucherType: string; voucherNo: string } {
  const slots = sequence.filter((s) => s.name.startsWith("W80_"));
  const present = slots.filter((s) => cols[s.name] !== undefined);

  if (present.length === slots.length) {
    const byLabel = (re: RegExp) => {
      const slot = slots.find((s) => re.test(normLabel(s.label)));
      return slot ? cols[slot.name] : "";
    };
    return {
      voucherType: byLabel(/^voucher type$/),
      voucherNo: byLabel(/^voucher no\.?$/),
    };
  }

  const values = present.map((s) => cols[s.name]).filter(Boolean);
  const last = values[values.length - 1] ?? "";
  if (/\d/.test(last)) {
    return { voucherType: values[values.length - 2] ?? "", voucherNo: last };
  }
  return { voucherType: last, voucherNo: "" };
}

/**
 * TDS often has the same width as the GST columns, so when Tally omits empty
 * cells the TDS value lands in a GST slot. TDS is withheld, so its sign is
 * opposite to the expense, while GST has the same sign.
 */
function recoverTds(
  cols: Record<string, string>,
  sequence: ColumnSlot[],
  legalAmount: number,
): { amount: number | null; unclear: boolean } {
  const tdsSlot = sequence.find((s) => s.name === "TDS");
  const group = sequence.filter((s) => s.width === tdsSlot?.width);
  const present = group.filter((s) => cols[s.name] !== undefined);
  const last = present[present.length - 1];
  if (!last || !cols[last.name]) return { amount: null, unclear: false };

  const amount = parseSignedAmount(cols[last.name]);
  if (amount === 0) return { amount: null, unclear: false };
  if (legalAmount === 0) return { amount: null, unclear: true };
  return amount * legalAmount < 0
    ? { amount, unclear: false }
    : { amount: null, unclear: false };
}

/**
 * Parse Tally HTML export (UTF-16 decoded text).
 */
export function parseHtml(text: string, fileName: string): ParseResult {
  const parser = new DOMParser();
  const doc = parser.parseFromString(text, "text/html");

  // --- Extract ledger name and date range from report header ---
  let ledgerName = "";
  let auditPeriod = "";
  const notes: string[] = [];

  for (const td of Array.from(doc.querySelectorAll("td"))) {
    const period = findAuditPeriod(td.textContent ?? "");
    if (period) {
      auditPeriod = period.label;
      break;
    }
  }

  // --- Find the data table (largest by row count) ---
  const tables = Array.from(doc.querySelectorAll("table"));
  if (!tables.length) {
    return { rows: [], ledgerName, auditPeriod, tdsLabel: "", notes, fileName };
  }
  const dataTable = tables.reduce((best, t) =>
    t.querySelectorAll("tr").length > best.querySelectorAll("tr").length
      ? t
      : best,
  );

  // --- Derive column sequence from the header row (or fall back) ---
  const headerTr = findHeaderRow(doc);
  let sequence: ColumnSlot[] = headerTr
    ? buildSequenceFromHeader(headerTr)
    : [];

  // Fallback if the header wasn't recognized or looks incomplete
  const recognizedCount = sequence.filter((s) =>
    ["Date", "Particulars", "Narration", "GrossTotal", "Legal"].includes(
      s.name,
    ),
  ).length;
  if (recognizedCount < 4) {
    sequence = FALLBACK_SEQUENCE;
  }

  // Ledger name = label of the "Legal" slot (the main ledger column)
  const legalSlot = sequence.find((s) => s.name === "Legal");
  if (legalSlot) {
    ledgerName = legalSlot.label;
  }
  if (!ledgerName) {
    ledgerName = "Legal & Professional Expenses";
  }

  const knownWidths = new Set(sequence.map((s) => s.width));

  const tdsLabel = sequence.find((s) => s.name === "TDS")?.label ?? "";
  const hasExplicitTds = tdsLabel !== "";

  // Match every row first: a layout row that wraps a voucher row yields the
  // same cells, so it is skipped when a row inside it is a voucher too.
  const matched = new Map<
    Element,
    { cols: Record<string, string>; date: Date }
  >();
  let unreadable = 0;
  for (const tr of Array.from(dataTable.querySelectorAll("tr"))) {
    const tds = Array.from(tr.querySelectorAll("td"));
    const cols = matchColumns(tds, sequence, knownWidths);
    const date = parseTallyDate(cols["Date"] ?? "");
    if (date) matched.set(tr, { cols, date });
    else if (/^\d/.test(cols["Date"] ?? "")) unreadable++;
  }

  const rows: TallyRow[] = [];
  let summaries = 0;
  let unclearTds = 0;

  for (const [tr, { cols, date }] of matched) {
    if (Array.from(tr.querySelectorAll("tr")).some((t) => matched.has(t))) {
      continue;
    }
    if (isSummaryLabel(cols["Particulars"])) {
      summaries++;
      continue;
    }

    const { voucherType, voucherNo } = resolveVoucher(cols, sequence);
    const legalAmount = parseSignedAmount(cols["Legal"] ?? "");

    // TDS: if the header had an explicit "TDS" column, use it directly.
    // Otherwise apply the provision heuristic for the original Legal ledger:
    // when |GrossTotal| < 0.05, the width-76 value is TDS (not GST reversal).
    let tdsAmount: number | null = null;
    if (hasExplicitTds) {
      if (cols["TDS"]) {
        tdsAmount = parseSignedAmount(cols["TDS"]);
      } else if (cols["TDS"] === undefined) {
        const tds = recoverTds(cols, sequence, legalAmount);
        tdsAmount = tds.amount;
        if (tds.unclear) unclearTds++;
      }
    } else if (Math.abs(parseSignedAmount(cols["GrossTotal"] ?? "")) < 0.05) {
      const w76 = cols["W76"] ?? cols["W76_2"] ?? cols["W76_3"] ?? "";
      if (w76) tdsAmount = parseSignedAmount(w76);
    }

    rows.push({
      date,
      particulars: cols["Particulars"]?.trim() ?? "",
      voucherType,
      voucherNo: voucherNo === "0" ? "" : voucherNo,
      narration: cols["Narration"]?.trim() ?? "",
      legalAmount,
      tdsAmount,
    });
  }

  if (summaries) notes.push(`Left out ${plural(summaries, "total or balance row")}.`);
  if (unreadable) notes.push(`Skipped ${plural(unreadable, "row")} with an unreadable date.`);
  if (unclearTds) notes.push(`TDS could not be identified in ${plural(unclearTds, "row")}. Check them against Tally.`);

  return { rows, ledgerName, auditPeriod, tdsLabel, notes, fileName };
}
