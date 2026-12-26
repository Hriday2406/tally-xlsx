import * as XLSX from "xlsx";
import type { TallyRow } from "./types";
import {
  amountSide,
  findAuditPeriod,
  isAmount,
  isSummaryLabel,
  normLabel,
  parseAmount,
  parseSignedAmount,
  parseTallyDate,
  plural,
  type AuditPeriod,
} from "./common";

const DAY_MS = 86400000;

/** Excel serial number → UTC date, independent of the computer's time zone. */
function fromSerial(serial: number, date1904: boolean): Date | null {
  if (serial <= 1000) return null;
  const days = Math.floor(serial) + (date1904 ? 1462 : 0);
  return new Date(Date.UTC(1899, 11, 30) + days * DAY_MS);
}

function swapDayMonth(d: Date): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCDate() - 1, d.getUTCMonth() + 1),
  );
}

/**
 * Opening a day-first text export in US-locale Excel turns "2/8/2025" into
 * 8 February and leaves "28/8/2025" as text. Every real date cell then has a
 * day of 12 or less. Only treat a file that way when something else confirms
 * it: dates outside the audit period, or leftover day-first text dates.
 */
function datesWereMisread(
  cells: unknown[],
  period: AuditPeriod | null,
  date1904: boolean,
): boolean {
  const dates = cells.flatMap((c) => {
    const d = typeof c === "number" ? fromSerial(c, date1904) : null;
    return d ? [d] : [];
  });
  if (!dates.length || dates.some((d) => d.getUTCDate() > 12)) return false;

  if (period) {
    const inside = (d: Date) => d >= period.from && d <= period.to;
    return !dates.every(inside) && dates.map(swapDayMonth).every(inside);
  }
  return cells.some((c) => {
    const m = typeof c === "string" && c.trim().match(/^(\d{1,2})\/\d{1,2}\/\d{2,4}$/);
    return m && +m[1] > 12;
  });
}

const NON_AMOUNT = new Set([
  "", "date", "particulars", "vch type", "voucher type", "type",
  "vch no.", "vch no", "voucher no.", "voucher no", "no.", "doc no", "doc no.",
  "buyer/supplier", "narration", "value", "gross total", "quantity", "rate",
  "balance", "closing balance",
]);

/** Row index of the header: the first of the top 20 with a "Date" cell. */
function findHeaderRowIndex(rows: unknown[][]): number {
  return rows.slice(0, 20).findIndex((r) => r.some((c) => normLabel(c) === "date"));
}

function readSheet(ws: XLSX.WorkSheet) {
  const raw: unknown[][] = XLSX.utils.sheet_to_json(ws, {
    header: 1, raw: true, defval: "",
  });
  // Text as displayed: Tally puts Dr/Cr in the number format.
  const text: unknown[][] = XLSX.utils.sheet_to_json(ws, {
    header: 1, raw: false, defval: "",
  });
  return { raw, text, headerIdx: findHeaderRowIndex(raw) };
}

export function parseXls(
  buffer: ArrayBuffer,
  fileName: string,
): { rows: TallyRow[]; ledgerName: string; auditPeriod: string; notes: string[] } {
  const wb = XLSX.read(buffer, { type: "array", dense: true });
  const date1904 = !!wb.Workbook?.WBProps?.date1904;
  const ledgerName = fileName.replace(/\.[^.]+$/, "").trim();
  const notes: string[] = [];

  const sheets = wb.SheetNames.map((name) => ({ name, ...readSheet(wb.Sheets[name]) }));
  const ledgers = sheets.filter((s) => s.headerIdx !== -1);
  const sheet = ledgers[0];
  if (!sheet) return { rows: [], ledgerName, auditPeriod: "", notes };
  if (ledgers.length > 1) {
    notes.push(`Only sheet “${sheet.name}” was read; ${plural(ledgers.length - 1, "other ledger sheet")} ignored.`);
  }

  const { raw, text, headerIdx } = sheet;
  let period: AuditPeriod | null = null;
  for (const r of text.slice(0, Math.max(headerIdx, 10))) {
    period ??= findAuditPeriod(r.join(" "));
  }

  const headers = raw[headerIdx].map(normLabel);
  const find = (...names: string[]) => headers.findIndex((h) => names.includes(h));
  const colDate = find("date");
  const colParticulars = find("particulars");
  const colVchType = find("vch type", "voucher type", "type");
  const colVchNo = find(
    "vch no.", "vch no", "voucher no.", "voucher no", "no.", "doc no", "doc no.",
  );
  const colNarration = find("narration");
  const colDebit = find("debit", "debit amount", "dr", "dr amount");
  const colCredit = find("credit", "credit amount", "cr", "cr amount");
  const hasDrCr = colDebit !== -1 || colCredit !== -1;

  const body = raw.slice(headerIdx + 1);
  let colAmount = find("amount", "net amount");
  if (!hasDrCr && colAmount === -1) {
    const candidates = headers.flatMap((h, i) =>
      !NON_AMOUNT.has(h) &&
      !/\btds\b/.test(h) &&
      body.some((r) => isAmount(r[i]) && parseAmount(r[i]) !== 0)
        ? [i]
        : [],
    );
    colAmount =
      candidates.find((i) => headers[i] === normLabel(ledgerName)) ??
      candidates[0] ??
      -1;
    notes.push(
      colAmount === -1
        ? "No amount column found, so every amount is zero."
        : `Amounts were read from “${String(raw[headerIdx][colAmount]).trim()}”. Check that this is the right column.`,
    );
  }

  const misread = datesWereMisread(body.map((r) => r[colDate]), period, date1904);
  if (misread) {
    notes.push("Day and month were swapped back because Excel had misread the dates. Check a few against Tally.");
  }

  const rows: TallyRow[] = [];
  let lastDate: Date | null = null; // carried forward for merged date cells
  let summaries = 0;
  let unreadable = 0;

  body.forEach((r, i) => {
    const shown = text[headerIdx + 1 + i] ?? [];
    const cell = (col: number) => (col === -1 ? "" : String(r[col] ?? "").trim());

    let amount = 0;
    if (hasDrCr) {
      amount = parseAmount(r[colDebit]) - parseAmount(r[colCredit]);
    } else if (colAmount !== -1) {
      const side = amountSide(shown[colAmount]);
      amount = side
        ? Math.abs(parseAmount(r[colAmount])) * (side === "cr" ? -1 : 1)
        : parseSignedAmount(r[colAmount]);
    }

    const particulars = cell(colParticulars);
    const voucherType = cell(colVchType);
    const voucherNo = cell(colVchNo);

    const label = r.find((c, col) => col !== colNarration && isSummaryLabel(c));
    if (label !== undefined) {
      if (/^opening/i.test(String(label).trim()) && amount !== 0) {
        notes.push(`Opening balance of ${amount.toLocaleString("en-IN")} was left out.`);
      } else summaries++;
      return;
    }

    const rawDate = r[colDate];
    let date: Date | null;
    if (typeof rawDate === "number") {
      date = fromSerial(rawDate, date1904);
      if (date && misread) date = swapDayMonth(date);
    } else {
      date = parseTallyDate(cell(colDate));
    }

    if (date) lastDate = date;
    else if (cell(colDate) !== "") {
      // Something is written there, but not a date: never guess one.
      if (/^\d/.test(cell(colDate))) unreadable++;
      return;
    } else {
      if (!particulars && !voucherType && !voucherNo) {
        if (amount !== 0 || parseAmount(r[colDebit]) !== 0) summaries++;
        return; // an amount with nothing else is Tally's total line
      }
      if (!lastDate) return;
      date = lastDate;
    }

    if (amount === 0 && !particulars && !voucherType && !voucherNo) return;

    rows.push({
      date,
      particulars,
      voucherType,
      voucherNo: voucherNo === "0" ? "" : voucherNo,
      narration: cell(colNarration),
      legalAmount: amount,
      tdsAmount: null,
    });
  });

  if (summaries) notes.push(`Left out ${plural(summaries, "total or balance row")}.`);
  if (unreadable) notes.push(`Skipped ${plural(unreadable, "row")} with an unreadable date.`);

  return { rows, ledgerName, auditPeriod: period?.label ?? "", notes };
}
