import ExcelJS from "exceljs";
import type { ConsolidatedRow } from "./types";
import { downloadBlob } from "@/lib/excel/generate";

export { downloadBlob };

const ACCOUNTING_FMT = '_ * #,##0_ ;_ * -#,##0_ ;_ * "-"_ ;_ @_ ';

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF44546A" },
};

const THIN: ExcelJS.BorderStyle = "thin";
const MEDIUM: ExcelJS.BorderStyle = "medium";

const YELLOW_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFFFF00" },
};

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

function applyDataBorders(row: ExcelJS.Row) {
  row.eachCell({ includeEmpty: true }, (cell, colNum) => {
    if (colNum < 2 || colNum > 10) return;
    cell.border = border(
      THIN,
      THIN,
      colNum === 2 ? MEDIUM : THIN,
      colNum === 10 ? MEDIUM : THIN,
    );
  });
}

export async function generateConsolidatedExcel(opts: {
  rows: ConsolidatedRow[];
  companyName: string;
  auditPeriod: string;
}): Promise<Blob> {
  const { rows, companyName, auditPeriod } = opts;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Consolidated Ledger");

  // Column widths per PRD spec
  ws.columns = [
    { key: "A", width: 1.33 },  // A: spacer
    { key: "B", width: 11.22 }, // B: Date
    { key: "C", width: 8.0 },   // C: Month
    { key: "D", width: 11.44 }, // D: Doc No
    { key: "E", width: 30.0 },  // E: Ledger Name
    { key: "F", width: 34.11 }, // F: Particulars
    { key: "G", width: 15.44 }, // G: Debit
    { key: "H", width: 13.11 }, // H: Credit
    { key: "I", width: 15.44 }, // I: Closing
    { key: "J", width: 15.44 }, // J: Balance
  ];

  // Row 1: spacer
  const r1 = ws.addRow([]);
  r1.height = 4.8;

  // Rows 2–5: meta
  const metaRows = [
    companyName,
    `Audit Period-${auditPeriod}`,
    "Final Audit",
    "Ledger Consolidation",
  ];
  for (const text of metaRows) {
    const r = ws.addRow(["", text]);
    r.getCell(2).font = { name: "Calibri", size: 11, bold: true };
  }

  const N = rows.length;
  const firstDataRow = 8;
  const lastDataRow = 7 + N;

  // Row 6: SUBTOTAL formulas
  const subtotalRow = ws.addRow([]);
  (
    [
      [7, `SUBTOTAL(9,G${firstDataRow}:G${lastDataRow})`],
      [8, `SUBTOTAL(9,H${firstDataRow}:H${lastDataRow})`],
      [9, `SUBTOTAL(9,I${firstDataRow}:I${lastDataRow})`],
      [10, `SUBTOTAL(9,J${firstDataRow}:J${lastDataRow})`],
    ] as [number, string][]
  ).forEach(([col, formula]) => {
    subtotalRow.getCell(col).value = {
      formula,
    } as ExcelJS.CellFormulaValue;
    subtotalRow.getCell(col).numFmt = ACCOUNTING_FMT;
  });

  // Row 7: column headers
  const headers = [
    "",
    "Date",
    "Month",
    "Doc No",
    "Ledger Name",
    "Particulars",
    "Debit",
    "Credit",
    "Closing",
    "Balance",
  ];
  const headerRow = ws.addRow(headers);
  headerRow.eachCell({ includeEmpty: true }, (cell, colNum) => {
    if (colNum < 2 || colNum > 10) return;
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
      colNum === 10 ? MEDIUM : THIN,
    );
    cell.alignment = {
      vertical: "middle",
      horizontal: colNum >= 7 ? "right" : "center",
      wrapText: false,
    };
  });

  // Data rows (8 to 7+N)
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNum = firstDataRow + i;
    const prevRowNum = rowNum - 1;

    const excelRow = ws.addRow([
      "",
      row.date,
      { formula: `TEXT(B${rowNum},"mmm")` } as ExcelJS.CellFormulaValue,
      row.voucherNo ? Number(row.voucherNo) || row.voucherNo : "",
      row.ledgerName,
      row.particulars,
      row.debit || 0,
      row.credit || 0,
      { formula: `IF(G${rowNum}<>0,G${rowNum},-H${rowNum})` } as ExcelJS.CellFormulaValue,
      i === 0
        ? ({ formula: `I${rowNum}` } as ExcelJS.CellFormulaValue)
        : ({
            formula: `IF(E${rowNum}=E${prevRowNum},J${prevRowNum}+I${rowNum},I${rowNum})`,
          } as ExcelJS.CellFormulaValue),
    ]);

    excelRow.getCell(2).numFmt = "dd-mmm-yy";
    [7, 8, 9, 10].forEach((col) => {
      excelRow.getCell(col).numFmt = ACCOUNTING_FMT;
    });

    const isSubtotal = row.particulars.trimStart().toUpperCase().startsWith("CURRENT TOTAL");

    excelRow.eachCell({ includeEmpty: true }, (cell, colNum) => {
      if (colNum < 2 || colNum > 10) return;
      cell.font = { name: "Calibri", size: 11, bold: isSubtotal };
      if (isSubtotal) cell.fill = YELLOW_FILL;
      if (colNum >= 7) {
        cell.alignment = { horizontal: "right" };
      } else if (colNum === 2) {
        cell.alignment = { horizontal: "left" };
      }
    });

    applyDataBorders(excelRow);
  }

  // Grand Total row
  const grandRow = ws.addRow([
    "",
    "Grand Total",
    "",
    "",
    "",
    "",
    { formula: `SUM(G${firstDataRow}:G${lastDataRow})` } as ExcelJS.CellFormulaValue,
    { formula: `SUM(H${firstDataRow}:H${lastDataRow})` } as ExcelJS.CellFormulaValue,
    { formula: `SUM(I${firstDataRow}:I${lastDataRow})` } as ExcelJS.CellFormulaValue,
    { formula: `SUM(J${firstDataRow}:J${lastDataRow})` } as ExcelJS.CellFormulaValue,
  ]);

  grandRow.eachCell({ includeEmpty: true }, (cell, colNum) => {
    if (colNum < 2 || colNum > 10) return;
    cell.font = { name: "Calibri", size: 11, bold: true };
    cell.fill = YELLOW_FILL;
    cell.border = border(
      THIN,
      MEDIUM,
      colNum === 2 ? MEDIUM : THIN,
      colNum === 10 ? MEDIUM : THIN,
    );
    if (colNum >= 7) {
      cell.numFmt = ACCOUNTING_FMT;
      cell.alignment = { horizontal: "right" };
    }
  });

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
