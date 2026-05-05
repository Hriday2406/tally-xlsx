import type { TallyRow, ParseResult } from "./types";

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

/** Parse a Tally amount string like "+1,03,250.00" or "-8,750.00" to a number */
function parseHtmlAmount(raw: string): number {
  const cleaned = raw.replace(/,/g, "").replace(/\+/, "").trim();
  if (!cleaned || cleaned === "-0.00" || cleaned === "0.00") return 0;
  return parseFloat(cleaned) || 0;
}

/** Parse Tally date string "1-Apr-25" or "28-Apr-25" */
function parseTallyDate(raw: string): Date | null {
  const match = raw.trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/);
  if (!match) return null;
  const months: Record<string, number> = {
    Jan: 0,
    Feb: 1,
    Mar: 2,
    Apr: 3,
    May: 4,
    Jun: 5,
    Jul: 6,
    Aug: 7,
    Sep: 8,
    Oct: 9,
    Nov: 10,
    Dec: 11,
  };
  const day = parseInt(match[1], 10);
  const month = months[match[2]];
  const year = 2000 + parseInt(match[3], 10);
  if (month === undefined) return null;
  return new Date(Date.UTC(year, month, day));
}

/**
 * Convert Tally date range "1-Apr-25 to 31-Mar-26"
 * → dot notation "01.04.2025 to 31.03.2026"
 */
function convertDateRange(tallyRange: string): string {
  const months: Record<string, string> = {
    Jan: "01",
    Feb: "02",
    Mar: "03",
    Apr: "04",
    May: "05",
    Jun: "06",
    Jul: "07",
    Aug: "08",
    Sep: "09",
    Oct: "10",
    Nov: "11",
    Dec: "12",
  };
  return tallyRange.replace(
    /(\d{1,2})-([A-Za-z]{3})-(\d{2})/g,
    (_match, d, m, y) => {
      const day = d.padStart(2, "0");
      const month = months[m] ?? "??";
      const year = `20${y}`;
      return `${day}.${month}.${year}`;
    },
  );
}

/** Normalize header label for case/whitespace-insensitive comparison. */
function normLabel(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Find the header TR of the data table: the TR whose combined TD text contains
 * the structural labels "Date", "Particulars", and "Narration".
 * Returns the TR element or null.
 */
function findHeaderRow(doc: Document): Element | null {
  const trs = Array.from(doc.querySelectorAll("tr"));
  for (const tr of trs) {
    const tds = Array.from(tr.querySelectorAll("td"));
    if (tds.length < 5) continue;
    const combined = tds.map((td) => normLabel(td.textContent ?? "")).join("|");
    if (
      combined.includes("date") &&
      combined.includes("particulars") &&
      combined.includes("narration")
    ) {
      return tr;
    }
  }
  return null;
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
 * Disambiguate the three width-80 columns.
 * Tally omits Buyer/Supplier for Journal entries.
 * Voucher Type contains alphabetic chars; Voucher No. is numeric.
 */
function resolveW80(cols: Record<string, string>): {
  voucherType: string;
  voucherNo: string;
} {
  const candidates = [cols["W80_1"], cols["W80_2"], cols["W80_3"]].filter(
    Boolean,
  );
  let voucherType = "";
  let voucherNo = "";

  for (const c of candidates) {
    if (!c) continue;
    if (/[A-Za-z]/.test(c)) {
      voucherType = c;
    } else if (/^\d+$/.test(c)) {
      voucherNo = c;
    }
  }
  return { voucherType, voucherNo };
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

  const allTds = Array.from(doc.querySelectorAll("td"));
  for (const td of allTds) {
    const t = td.textContent?.trim() ?? "";
    // Date range pattern: "1-Apr-25 to 31-Mar-26"
    const rangeMatch = t.match(
      /\d{1,2}-[A-Za-z]{3}-\d{2}\s+to\s+\d{1,2}-[A-Za-z]{3}-\d{2}/,
    );
    if (rangeMatch && !auditPeriod) {
      auditPeriod = convertDateRange(rangeMatch[0]);
    }
  }

  // --- Find the data table (largest by row count) ---
  const tables = Array.from(doc.querySelectorAll("table"));
  if (!tables.length) {
    return { rows: [], ledgerName, auditPeriod, fileName };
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

  const allRows = Array.from(dataTable.querySelectorAll("tr"));
  const rows: TallyRow[] = [];
  // Deduplicate: outer wrapper TRs produce the same column data as their inner
  // data TRs (via deep querySelectorAll). Track seen rows by composite key.
  const seen = new Set<string>();

  for (const tr of allRows) {
    const tds = Array.from(tr.querySelectorAll("td"));
    if (!tds.length) continue;

    const cols = matchColumns(tds, sequence, knownWidths);

    const dateStr = cols["Date"] ?? "";
    const date = parseTallyDate(dateStr);
    if (!date) continue;

    const { voucherType, voucherNo } = resolveW80(cols);

    const dedupKey = `${dateStr}|${cols["Particulars"] ?? ""}|${cols["Narration"] ?? ""}|${voucherType}|${voucherNo}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const legalRaw = cols["Legal"] ?? "";
    const legalAmount = legalRaw ? parseHtmlAmount(legalRaw) : 0;

    // TDS: if the header had an explicit "TDS" column, use it directly.
    // Otherwise apply the provision heuristic for the original Legal ledger:
    // when |GrossTotal| < 0.05, the width-76 value is TDS (not GST reversal).
    let tdsAmount: number | null = null;
    const hasExplicitTds = sequence.some((s) => s.name === "TDS");
    if (hasExplicitTds) {
      const tdsRaw = cols["TDS"] ?? "";
      if (tdsRaw) {
        tdsAmount = parseHtmlAmount(tdsRaw);
      }
    } else {
      const grossRaw = cols["GrossTotal"] ?? "";
      const grossTotal = grossRaw ? Math.abs(parseHtmlAmount(grossRaw)) : 0;
      const isProvision = grossTotal < 0.05;
      if (isProvision) {
        const w76 = cols["W76"] ?? cols["W76_2"] ?? cols["W76_3"] ?? "";
        if (w76) {
          tdsAmount = parseHtmlAmount(w76);
        }
      }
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

  return { rows, ledgerName, auditPeriod, fileName };
}
