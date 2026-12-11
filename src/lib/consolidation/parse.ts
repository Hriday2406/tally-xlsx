import { parseCsv } from "@/lib/parsers/csv-parser";
import { parseHtml } from "@/lib/parsers/html-parser";
import type { ConsolidatedRow } from "./types";

export function extractLedgerName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "").trim();
}

/**
 * Decode a buffer trying UTF-16 (with BOM) first, then UTF-8.
 * Tally exports vary: some are UTF-16 LE with BOM, some are UTF-8.
 */
function smartDecode(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const hasUtf16LeBom = bytes[0] === 0xff && bytes[1] === 0xfe;
  const hasUtf16BeBom = bytes[0] === 0xfe && bytes[1] === 0xff;
  if (hasUtf16LeBom || hasUtf16BeBom) {
    return new TextDecoder("utf-16").decode(buffer);
  }
  // UTF-8 BOM or plain UTF-8
  return new TextDecoder("utf-8").decode(buffer);
}

function toConsolidatedRows(
  tallyRows: { date: Date; particulars: string; voucherType: string; voucherNo: string; narration: string; legalAmount: number }[],
  ledgerName: string,
): ConsolidatedRow[] {
  return tallyRows.map((row) => {
    const amount = row.legalAmount;
    return {
      date: row.date,
      particulars: row.particulars,
      voucherType: row.voucherType,
      voucherNo: row.voucherNo,
      narration: row.narration,
      debit: amount > 0 ? amount : 0,
      credit: amount < 0 ? -amount : 0,
      ledgerName,
    };
  });
}

export async function parseFileForConsolidation(
  file: File,
  ledgerName: string,
): Promise<ConsolidatedRow[]> {
  const buffer = await file.arrayBuffer();
  const ext = file.name.split(".").pop()?.toLowerCase();

  // Real Excel binary files (XLS / XLSX) — parse with SheetJS
  if (ext === "xls" || ext === "xlsx") {
    // SheetJS is large, so it loads only when an Excel file is dropped.
    const { parseXls } = await import("@/lib/parsers/xls-parser");
    const result = parseXls(buffer, file.name);
    if (result.rows.length === 0) {
      // XLS might actually be HTML-in-disguise — try text decode fallback
      const text = smartDecode(buffer);
      const htmlResult = parseHtml(text, file.name);
      if (htmlResult.rows.length > 0) {
        return toConsolidatedRows(htmlResult.rows, ledgerName);
      }
      throw new Error(
        "No data rows found. Make sure this is a Tally ledger export (.xls or .xlsx).",
      );
    }
    return toConsolidatedRows(result.rows, ledgerName);
  }

  const text = smartDecode(buffer);

  if (ext === "html" || ext === "htm") {
    const result = parseHtml(text, file.name);
    if (result.rows.length === 0) {
      throw new Error(
        "No data rows found. Verify this is a valid Tally HTML export.",
      );
    }
    return toConsolidatedRows(result.rows, ledgerName);
  }

  // .txt / .csv — ASCII export
  const result = parseCsv(text, file.name);
  if (result.rows.length === 0) {
    throw new Error(
      "No data rows found. Verify this is a valid Tally ASCII export.",
    );
  }
  return toConsolidatedRows(result.rows, ledgerName);
}

export function consolidateAndSort(
  ledgerFiles: { rows: ConsolidatedRow[] }[],
): ConsolidatedRow[] {
  const all: ConsolidatedRow[] = ledgerFiles.flatMap((lf) => lf.rows);

  all.sort((a, b) => {
    const ledgerCmp = a.ledgerName.localeCompare(b.ledgerName);
    if (ledgerCmp !== 0) return ledgerCmp;
    return a.date.getTime() - b.date.getTime();
  });

  return all;
}
