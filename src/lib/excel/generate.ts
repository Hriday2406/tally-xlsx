import ExcelJS from "exceljs";
import type { TallyRow } from "../parsers/types";

export interface GenerateOptions {
  rows: TallyRow[];
  companyName: string;
  auditPeriod: string;
  ledgerName: string;
  tdsLabel: string;
}

/** Excel accounting number format — comma-separated, shows "-" for blank */
const ACCOUNTING_FMT = '_ * #,##0_ ;_ * -#,##0_ ;_ * "-"_ ;_ @_ ';

/** Header fill color #44546A (Office Theme dk2) */
const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF44546A" },
};

const THIN: ExcelJS.BorderStyle = "thin";
const MEDIUM: ExcelJS.BorderStyle = "medium";

function border(
  top: ExcelJS.BorderStyle,
  bottom: ExcelJS.BorderStyle,
  left: ExcelJS.BorderStyle,
  right: ExcelJS.BorderStyle,
): Partial<ExcelJS.Borders> {
  return {
    top: { style: top },
    bottom: { style: bottom },
    left: { style: left },
    right: { style: right },
  };
}

/** Apply data-row borders: thin all sides, medium on col B (left) and col H (right) */
function applyDataBorders(row: ExcelJS.Row) {
  row.eachCell({ includeEmpty: true }, (cell, colNum) => {
    if (colNum < 2 || colNum > 8) return;
    const isLeft = colNum === 2;
    const isRight = colNum === 8;
    cell.border = border(
      THIN,
      THIN,
      isLeft ? MEDIUM : THIN,
      isRight ? MEDIUM : THIN,
    );
  });
}

/** Format a JS Date to "dd-mmm-yy" string for Excel serial + format */
function toExcelDate(date: Date): Date {
  return date; // ExcelJS accepts Date objects directly with numFmt
}

export async function generateExcel(opts: GenerateOptions): Promise<Blob> {
  const { rows, companyName, auditPeriod, ledgerName, tdsLabel } = opts;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Sheet1");

  // --- Column widths ---
  ws.columns = [
    { key: "A", width: 1.33 }, // A: spacer
    { key: "B", width: 11.22 }, // B: Date
    { key: "C", width: 34.11 }, // C: Particulars
    { key: "D", width: 12.55 }, // D: Voucher Type
    { key: "E", width: 11.44 }, // E: Voucher No.
    { key: "F", width: 95.44 }, // F: Narration
    { key: "G", width: 15.44 }, // G: Legal & Prof Exp
    { key: "H", width: 13.11 }, // H: TDS
  ];

  // --- Row 1: Spacer ---
  const r1 = ws.addRow([]);
  r1.height = 4.8;

  // --- Rows 2–5: Meta ---
  const metaRows = [
    companyName,
    auditPeriod ? `Audit Period-${auditPeriod}` : "Audit Period",
    "Final Audit",
    ledgerName,
  ];
  for (const text of metaRows) {
    const r = ws.addRow(["", text]);
    r.getCell(2).font = { name: "Calibri", size: 11, bold: true };
  }

  // --- Row 6: SUBTOTAL formulas ---
  const N = rows.length;
  const lastDataRow = 7 + N;
  const subtotalRow = ws.addRow([]);
  subtotalRow.getCell(7).value = {
    formula: `SUBTOTAL(9,G8:G${lastDataRow})`,
  } as ExcelJS.CellFormulaValue;
  subtotalRow.getCell(8).value = {
    formula: `SUBTOTAL(9,H8:H${lastDataRow})`,
  } as ExcelJS.CellFormulaValue;
  subtotalRow.getCell(7).numFmt = ACCOUNTING_FMT;
  subtotalRow.getCell(8).numFmt = ACCOUNTING_FMT;

  // --- Row 7: Column headers ---
  const headers = [
    "",
    "Date",
    "Particulars",
    "Voucher Type",
    "Voucher No.",
    "Narration",
    ledgerName || "Amount",
    tdsLabel || "TDS",
  ];
  const headerRow = ws.addRow(headers);
  headerRow.eachCell({ includeEmpty: true }, (cell, colNum) => {
    if (colNum < 2 || colNum > 8) return;
    cell.fill = HEADER_FILL;
    cell.font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.border = border(
      MEDIUM,
      MEDIUM,
      colNum === 2 ? MEDIUM : THIN,
      colNum === 8 ? MEDIUM : THIN,
    );
    cell.alignment = {
      vertical: "middle",
      horizontal: "center",
      wrapText: false,
    };
  });

  // --- Rows 8 to 7+N: Data rows ---
  for (const row of rows) {
    const excelRow = ws.addRow([
      "",
      toExcelDate(row.date),
      row.particulars,
      row.voucherType,
      row.voucherNo,
      row.narration,
      row.legalAmount || 0,
      row.tdsAmount ?? 0,
    ]);

    // Date format
    excelRow.getCell(2).numFmt = "dd-mmm-yy";

    // Accounting format for G and H
    excelRow.getCell(7).numFmt = ACCOUNTING_FMT;
    excelRow.getCell(8).numFmt = ACCOUNTING_FMT;

    // Font
    excelRow.eachCell({ includeEmpty: true }, (cell, colNum) => {
      if (colNum < 2 || colNum > 8) return;
      cell.font = { name: "Calibri", size: 11 };
    });

    applyDataBorders(excelRow);
  }

  // --- Grand Total row ---
  const grandRow = ws.addRow([
    "",
    "Grand Total",
    "",
    "",
    "",
    "",
    { formula: `SUM(G8:G${lastDataRow})` } as ExcelJS.CellFormulaValue,
    { formula: `SUM(H8:H${lastDataRow})` } as ExcelJS.CellFormulaValue,
  ]);

  grandRow.eachCell({ includeEmpty: true }, (cell, colNum) => {
    if (colNum < 2 || colNum > 8) return;
    cell.font = { name: "Calibri", size: 11, bold: true };
    const isLeft = colNum === 2;
    const isRight = colNum === 8;
    cell.border = border(
      THIN,
      MEDIUM,
      isLeft ? MEDIUM : THIN,
      isRight ? MEDIUM : THIN,
    );
  });

  grandRow.getCell(7).numFmt = ACCOUNTING_FMT;
  grandRow.getCell(8).numFmt = ACCOUNTING_FMT;

  // --- Write to Blob ---
  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
