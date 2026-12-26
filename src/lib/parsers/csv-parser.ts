import type { TallyRow, ParseResult } from "./types";
import {
  amountSide,
  findAuditPeriod,
  isSummaryLabel,
  normLabel,
  parseAmount,
  parseSignedAmount,
  parseTallyDate,
  plural,
} from "./common";

/**
 * Split CSV text into records. Quoted fields may contain commas, line breaks
 * and doubled quotes. A quote closes a field only before a delimiter, so a
 * stray one inside a narration (5" pipe) is kept as text.
 */
function parseRecords(text: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let inQuotes = false;

  const endField = () => {
    record.push(field.trim());
    field = "";
  };
  const endRecord = () => {
    endField();
    if (record.some((f) => f !== "")) records.push(record);
    record = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch !== '"') field += ch;
      else if (next === undefined || /[,\r\n]/.test(next)) inQuotes = false;
      else {
        field += '"';
        if (next === '"') i++;
      }
    } else if (ch === '"' && field.trim() === "") {
      field = "";
      inQuotes = true;
    } else if (ch === ",") endField();
    else if (ch === "\n") endRecord();
    else if (ch !== "\r") field += ch;
  }
  endRecord();
  return records;
}

const NON_AMOUNT = new Set([
  "", "date", "particulars", "buyer/supplier", "voucher type", "vch type",
  "voucher no.", "voucher no", "vch no.", "vch no", "narration", "value",
  "gross total", "quantity", "rate", "balance", "closing balance",
]);

interface Columns {
  date: number;
  particulars: number;
  voucherType: number;
  voucherNo: number;
  narration: number;
  amount: number;
  tds: number;
  debit: number;
  credit: number;
}

/** Layout of the Legal & Professional register, for files with no header. */
const DEFAULT_COLUMNS: Columns = {
  date: 0,
  particulars: 1,
  voucherType: 3,
  voucherNo: 4,
  narration: 5,
  amount: 8,
  tds: 19,
  debit: -1,
  credit: -1,
};

function columnsFromHeader(header: string[]): Columns {
  const labels = header.map(normLabel);
  const find = (...names: string[]) =>
    labels.findIndex((l) => names.includes(l));
  const isTds = (l: string) => /\btds\b/.test(l);
  // The ledger's own column is the first one after Gross Total.
  const gross = labels.indexOf("gross total");
  return {
    date: find("date"),
    particulars: find("particulars"),
    voucherType: find("voucher type", "vch type"),
    voucherNo: find("voucher no.", "voucher no", "vch no.", "vch no"),
    narration: find("narration"),
    debit: find("debit", "debit amount"),
    credit: find("credit", "credit amount"),
    amount: labels.findIndex(
      (l, i) => i > gross && !NON_AMOUNT.has(l) && !isTds(l),
    ),
    tds: labels.findIndex(isTds),
  };
}

/** Registers store debits as negative; an explicit Dr/Cr overrides that. */
function registerAmount(raw: string): number {
  return amountSide(raw) ? parseSignedAmount(raw) : -parseAmount(raw) || 0;
}

/** Parse a Tally ASCII (comma-delimited) export. */
export function parseCsv(text: string, fileName: string): ParseResult {
  const records = parseRecords(text);
  const notes: string[] = [];

  const headerIdx = records.findIndex((r) => {
    const labels = r.map(normLabel);
    return labels.includes("date") && labels.includes("particulars");
  });
  const header = headerIdx === -1 ? [] : records[headerIdx];
  const cols = headerIdx === -1 ? DEFAULT_COLUMNS : columnsFromHeader(header);
  const hasDrCr = cols.debit !== -1 || cols.credit !== -1;

  let auditPeriod = "";
  for (const r of records.slice(0, headerIdx === -1 ? 10 : headerIdx)) {
    auditPeriod ||= findAuditPeriod(r.join(" "))?.label ?? "";
  }

  const rows: TallyRow[] = [];
  let summaries = 0;
  let unreadable = 0;

  for (const r of records.slice(headerIdx + 1)) {
    const cell = (i: number) => (i === -1 ? "" : (r[i] ?? ""));
    const date = parseTallyDate(cell(cols.date));
    if (!date) {
      if (/^\d{1,2}[-/. ]/.test(cell(cols.date))) unreadable++;
      continue; // title, header or total
    }
    if (isSummaryLabel(cell(cols.particulars))) {
      summaries++;
      continue;
    }

    const tdsRaw = cell(cols.tds);
    const voucherNo = cell(cols.voucherNo);
    rows.push({
      date,
      particulars: cell(cols.particulars),
      voucherType: cell(cols.voucherType),
      voucherNo: voucherNo === "0" ? "" : voucherNo,
      narration: cell(cols.narration),
      legalAmount: hasDrCr
        ? Math.abs(parseAmount(cell(cols.debit))) -
          Math.abs(parseAmount(cell(cols.credit)))
        : registerAmount(cell(cols.amount)),
      tdsAmount: tdsRaw ? registerAmount(tdsRaw) : null,
    });
  }

  if (rows.length && headerIdx === -1) {
    notes.push(
      "No column headings found, so the Legal & Professional layout was assumed. Check the amounts.",
    );
  } else if (rows.length && !hasDrCr && cols.amount === -1) {
    notes.push("No amount column found, so every amount is zero.");
  }
  if (summaries) notes.push(`Left out ${plural(summaries, "total or balance row")}.`);
  if (unreadable) notes.push(`Skipped ${plural(unreadable, "row")} with an unreadable date.`);

  return {
    rows,
    ledgerName:
      headerIdx === -1
        ? "Legal & Professional Expenses"
        : hasDrCr
          ? ""
          : (header[cols.amount] ?? ""),
    auditPeriod,
    tdsLabel: headerIdx === -1 ? "TDS Professional U/s 194-J" : (header[cols.tds] ?? ""),
    notes,
    fileName,
  };
}
