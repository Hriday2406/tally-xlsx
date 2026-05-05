import * as XLSX from "xlsx";
import type { TallyRow } from "./types";

const MONTH_MAP: Record<string, number> = {
  Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
  Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
};

function parseTallyDate(raw: unknown): Date | null {
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    // Excel stores slash-format dates (e.g. "2/8/2025") as M/D/YYYY serials.
    // Tally India uses DD/MM/YYYY, so swap day↔month when both are ≤ 12
    // (i.e. the date is ambiguous and Excel likely misread it as US format).
    const d = raw.getDate();
    const m = raw.getMonth(); // 0-based
    if (d <= 12 && d !== m + 1) {
      const swapped = new Date(Date.UTC(raw.getFullYear(), d - 1, m + 1));
      if (!isNaN(swapped.getTime()) && swapped.getUTCDate() === m + 1) {
        return swapped;
      }
    }
    return new Date(Date.UTC(raw.getFullYear(), raw.getMonth(), raw.getDate()));
  }
  if (typeof raw === "string") {
    const s = raw.trim();
    // "28-Apr-25" or "28-Apr-2025"
    const m = s.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/);
    if (m) {
      const day = parseInt(m[1], 10);
      const mon = MONTH_MAP[m[2].charAt(0).toUpperCase() + m[2].slice(1).toLowerCase()];
      const yr = parseInt(m[3], 10);
      if (mon !== undefined) return new Date(Date.UTC(yr < 100 ? 2000 + yr : yr, mon, day));
    }
    // "28/04/2025" or "28-04-2025" — Indian DD/MM/YYYY
    const m2 = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
    if (m2) {
      const day = parseInt(m2[1], 10);
      const mon = parseInt(m2[2], 10) - 1;
      const yr = parseInt(m2[3], 10);
      return new Date(Date.UTC(yr < 100 ? 2000 + yr : yr, mon, day));
    }
  }
  if (typeof raw === "number" && raw > 1000) {
    const epoch = new Date(Date.UTC(1899, 11, 30));
    const d = new Date(epoch.getTime() + raw * 86400000);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

function parseAmount(raw: unknown): number {
  if (typeof raw === "number") return raw;
  if (typeof raw === "string") {
    const cleaned = raw.replace(/,/g, "").replace(/[()]/g, "").trim();
    if (!cleaned || cleaned === "-" || cleaned === "") return 0;
    return parseFloat(cleaned) || 0;
  }
  return 0;
}

function normHeader(v: unknown): string {
  return String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

const STRUCTURAL_HEADERS = new Set([
  "date", "particulars", "vch type", "voucher type", "type",
  "vch no.", "vch no", "voucher no.", "voucher no", "no.",
  "narration", "balance", "closing balance",
]);

/**
 * Find the header row: first row (within first 20) that has "date" as a cell value.
 */
function findHeaderRowIndex(rows: unknown[][]): number {
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const norms = (rows[i] ?? []).map(normHeader);
    if (norms.some((n) => n === "date")) return i;
  }
  return -1;
}

/**
 * Detect debit/credit column indices from headers.
 * Returns { colDebit, colCredit, colAmount } — any may be -1.
 */
function detectAmountCols(headers: string[]): {
  colDebit: number;
  colCredit: number;
  colAmount: number;
} {
  let colDebit = -1, colCredit = -1, colAmount = -1;

  for (let i = 0; i < headers.length; i++) {
    const h = headers[i];
    if (h === "debit" || h === "debit amount" || h === "dr" || h === "dr amount") colDebit = i;
    else if (h === "credit" || h === "credit amount" || h === "cr" || h === "cr amount") colCredit = i;
    else if (h === "amount" || h === "net amount") colAmount = i;
  }

  // Fallback: if still nothing, the first non-structural numeric-looking column
  // after the structural ones is probably the amount
  if (colDebit === -1 && colCredit === -1 && colAmount === -1) {
    for (let i = 0; i < headers.length; i++) {
      if (!STRUCTURAL_HEADERS.has(headers[i]) && headers[i] !== "") {
        colAmount = i;
        break;
      }
    }
  }

  return { colDebit, colCredit, colAmount };
}

export function parseXls(
  buffer: ArrayBuffer,
  fileName: string,
): { rows: TallyRow[]; ledgerName: string; auditPeriod: string } {
  const wb = XLSX.read(buffer, { type: "array", cellDates: true, dense: true });
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];

  // Raw: Date objects for date cells, numbers for numeric
  const dataRaw: unknown[][] = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    raw: true,
    defval: "",
  });

  // Formatted: all cells as strings
  const dataFmt: unknown[][] = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    raw: false,
    dateNF: "DD-MMM-YY",
    defval: "",
  });


  // --- Scan meta rows ---
  let ledgerName = fileName.replace(/\.[^.]+$/, "").trim();
  let auditPeriod = "";
  const periodRe = /(\d{1,2}[-./][A-Za-z0-9]+[-./]\d{2,4})\s+to\s+(\d{1,2}[-./][A-Za-z0-9]+[-./]\d{2,4})/i;
  for (let i = 0; i < Math.min(dataFmt.length, 10); i++) {
    const rowText = (dataFmt[i] ?? []).join(" ");
    const m = rowText.match(periodRe);
    if (m && !auditPeriod) auditPeriod = m[0];
  }

  // --- Find header row ---
  const headerIdx = findHeaderRowIndex(dataRaw);
  if (headerIdx === -1) {
    console.warn("[xls-parser] Header row not found");
    return { rows: [], ledgerName, auditPeriod };
  }

  const headers = (dataRaw[headerIdx] ?? []).map(normHeader);

  const colDate = headers.findIndex((h) => h === "date");
  const colParticulars = headers.findIndex((h) => h === "particulars");
  const colVchType = headers.findIndex((h) =>
    h === "vch type" || h === "voucher type" || h === "type",
  );
  const colVchNo = headers.findIndex((h) =>
    h === "vch no." || h === "vch no" || h === "voucher no." ||
    h === "voucher no" || h === "no." || h === "doc no" || h === "doc no.",
  );
  const colNarration = headers.findIndex((h) => h === "narration");
  const { colDebit, colCredit, colAmount } = detectAmountCols(headers);


  if (colDate === -1) {
    console.warn("[xls-parser] Date column not found in header");
    return { rows: [], ledgerName, auditPeriod };
  }

  const rows: TallyRow[] = [];
  const seen = new Set<string>();
  let lastDate: Date | null = null; // carry forward for merged date cells

  for (let i = headerIdx + 1; i < dataRaw.length; i++) {
    const rowRaw = dataRaw[i] ?? [];
    const rowFmt = dataFmt[i] ?? [];

    // Try raw first (Date object or serial), then formatted string
    const rawDateCell = rowRaw[colDate];
    const fmtDateCell = rowFmt[colDate];
    let date = parseTallyDate(rawDateCell) ?? parseTallyDate(fmtDateCell);

    // Carry forward last valid date for merged/empty date cells
    if (!date && lastDate) {
      // Only carry forward if this row has meaningful content (particulars or amount)
      const hasContent =
        String(rowRaw[colParticulars] ?? "").trim() !== "" ||
        parseAmount(rowRaw[colDebit === -1 ? colAmount : colDebit]) !== 0 ||
        parseAmount(rowRaw[colCredit === -1 ? colAmount : colCredit]) !== 0;
      if (!hasContent) continue;
      date = lastDate;
    } else if (!date) {
      continue;
    } else {
      lastDate = date;
    }

    // Amounts
    let legalAmount = 0;
    if (colDebit !== -1 && colCredit !== -1) {
      const debit = parseAmount(rowRaw[colDebit]);
      const credit = parseAmount(rowRaw[colCredit]);
      legalAmount = debit - credit;
    } else if (colAmount !== -1) {
      legalAmount = parseAmount(rowRaw[colAmount]);
    }

    const particulars = colParticulars !== -1 ? String(rowRaw[colParticulars] ?? "").trim() : "";
    const voucherType = colVchType !== -1 ? String(rowRaw[colVchType] ?? "").trim() : "";
    const voucherNoRaw = colVchNo !== -1 ? String(rowRaw[colVchNo] ?? "").trim() : "";
    const voucherNo = voucherNoRaw === "0" ? "" : voucherNoRaw;
    const narration = colNarration !== -1 ? String(rowRaw[colNarration] ?? "").trim() : "";

    // Skip pure-zero summary rows with no particulars (closing balance etc.)
    if (legalAmount === 0 && particulars === "" && voucherType === "" && voucherNo === "") {
      continue;
    }

    const dedupKey = `${date.toISOString()}|${particulars}|${voucherType}|${voucherNo}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    rows.push({ date, particulars, voucherType, voucherNo, narration, legalAmount, tdsAmount: null });
  }

  return { rows, ledgerName, auditPeriod };
}
