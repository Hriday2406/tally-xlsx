import type { TallyRow, ParseResult } from "./types";

/**
 * Split a single CSV line respecting quoted fields (narrations contain commas).
 */
function csvSplit(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

/**
 * Parse a date string in Tally format: d-MMM-yy or dd-MMM-yy
 * e.g. "28-Apr-25" → Date(2025, 3, 28)
 */
function parseTallyDate(raw: string): Date | null {
  const match = raw.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/);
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
 * Parse a numeric amount string from Tally CSV.
 * Returns 0 for empty/invalid values.
 */
function parseAmount(raw: string): number {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return 0;
  return parseFloat(cleaned) || 0;
}

/**
 * Parse Tally ASCII CSV export (UTF-16 decoded text).
 *
 * Fixed column mapping:
 *  0  → Date
 *  1  → Particulars
 *  3  → Voucher Type
 *  4  → Voucher No.
 *  5  → Narration
 *  8  → Legal & Prof Exp amount (negate: Tally stores debits as negative)
 *  19 → TDS Professional U/s 194-J (negate: Tally stores as positive credit)
 */
export function parseCsv(text: string, fileName: string): ParseResult {
  const lines = text.split(/\r?\n/);
  const rows: TallyRow[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const cols = csvSplit(trimmed);
    if (cols.length < 9) continue;

    const date = parseTallyDate(cols[0]);
    if (!date) continue; // skip header/summary rows

    const legalRaw = cols[8] ?? "";
    const tdsRaw = cols[19] ?? "";

    const legalAmount = -parseAmount(legalRaw); // negate: Tally debit = negative
    const tdsRaw2 = tdsRaw.trim();
    const tdsAmount = tdsRaw2 ? -parseAmount(tdsRaw2) : null; // negate; null if blank

    const voucherNoRaw = cols[4]?.trim() ?? "";
    const voucherNo = voucherNoRaw === "0" ? "" : voucherNoRaw;

    rows.push({
      date,
      particulars: cols[1]?.trim() ?? "",
      voucherType: cols[3]?.trim() ?? "",
      voucherNo,
      narration: cols[5]?.trim() ?? "",
      legalAmount,
      tdsAmount,
    });
  }

  return {
    rows,
    ledgerName: "Legal & Professional Expenses",
    auditPeriod: "",
    fileName,
  };
}
