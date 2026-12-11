// Generates synthetic Tally-style exports for tally-xlsx/samples.
// Usage (from the repo root, after npm install): node samples/make-samples.mjs
// All company, ledger and party names are invented.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const outDir = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const XLSX = require("xlsx");

const COMPANY = "Acme Widgets Pvt. Ltd. (Sample Data)";
const PERIOD = "1-Apr-25 to 31-Mar-26";

// ---------------------------------------------------------------------------
// Single ledger: "Legal & Professional Expenses" columnar register
// amount = debit to the ledger (positive), negative = credit
// ---------------------------------------------------------------------------
const LEGAL_ROWS = [
  ["12-Apr-25", "Acme Legal Associates", "Acme Legal Associates", "Purchase", "14", "Retainer for April 2025, contract review", 25000, 2500],
  ["3-May-25", "Placeholder & Co. Chartered Accountants", "Placeholder & Co. Chartered Accountants", "Purchase", "27", "Statutory audit fee, first instalment", 60000, 6000],
  ["19-Jun-25", "Demo Registrar Services", "Demo Registrar Services", "Payment", "41", "Annual return filing charges", 4500, null],
  ["8-Jul-25", "Sample Notary Office", "Sample Notary Office", "Payment", "52", "Notarisation of lease deed, 3 copies", 1200, null],
  ["21-Aug-25", "Acme Legal Associates", "Acme Legal Associates", "Purchase", "66", "Legal opinion on supplier dispute", 40000, 4000],
  ["30-Sep-25", "Fictional IP Attorneys LLP", "Fictional IP Attorneys LLP", "Purchase", "78", "Trademark renewal, classes 9 and 42", 18500, 1850],
  ["14-Nov-25", "Placeholder & Co. Chartered Accountants", "Placeholder & Co. Chartered Accountants", "Purchase", "95", "Tax audit fee for FY 2024-25", 35000, 3500],
  ["9-Dec-25", "Demo Registrar Services", "Demo Registrar Services", "Payment", "103", "Share transfer processing fees", 2750, null],
  ["22-Jan-26", "Acme Legal Associates", "Acme Legal Associates", "Purchase", "117", "Drafting of vendor agreements", 30000, 3000],
  ["5-Mar-26", "Sample Notary Office", "Sample Notary Office", "Payment", "131", "Affidavit attestation", 800, null],
  ["31-Mar-26", "Audit Fees Payable", "", "Journal", "142", "Provision for statutory audit fee, FY 2025-26", 75000, 7500],
  ["31-Mar-26", "Acme Legal Associates", "", "Journal", "143", "Reversal of excess provision for legal fees", -5000, null],
];

const LEGAL_HEADERS = [
  "Date", "Particulars", "Buyer/Supplier", "Voucher Type", "Voucher No.",
  "Narration", "Value", "Gross Total", "Legal & Professional Exp.",
  "Expenses Payable", "Audit Fees", "IGST", "CGST", "SGST",
  "Printing & Stationery", "Postage & Courier", "Misc Exp", "Prepaid Expenses",
  "Bank Charges", "TDS Professional U/s 194-J",
];

// Indian digit grouping: 103250 -> 1,03,250.00
function inr(n) {
  const neg = n < 0;
  const [int, dec] = Math.abs(n).toFixed(2).split(".");
  let head = int.slice(0, -3);
  const tail = int.slice(-3);
  head = head.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}${head ? head + "," : ""}${tail}.${dec}`;
}

function utf16leWithBom(text) {
  return Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]);
}

// --- ASCII (comma-delimited) --------------------------------------------------
// Tally's ASCII register: debits to the ledger are negative, credits positive.
function asciiLedger() {
  const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const lines = [];
  lines.push(q(COMPANY));
  lines.push(q("Legal & Professional Expenses"));
  lines.push(q(PERIOD));
  lines.push("");
  lines.push(LEGAL_HEADERS.map(q).join(","));
  let totalLegal = 0;
  let totalTds = 0;
  for (const [date, part, supplier, vtype, vno, narr, amt, tds] of LEGAL_ROWS) {
    const cols = new Array(20).fill("");
    cols[0] = date;
    cols[1] = part;
    cols[2] = supplier;
    cols[3] = vtype;
    cols[4] = vno;
    cols[5] = narr;
    // Gross Total: party credit net of TDS (blank for journals)
    cols[7] = vtype === "Journal" ? "" : inr(amt - (tds ?? 0));
    cols[8] = inr(-amt); // debit to ledger stored as negative
    if (tds) {
      cols[9] = vtype === "Journal" ? inr(amt - tds) : "";
      cols[19] = inr(tds); // TDS credit stored as positive
    }
    totalLegal += amt;
    totalTds += tds ?? 0;
    lines.push(cols.map(q).join(","));
  }
  const totals = new Array(20).fill("");
  totals[0] = "Grand Total";
  totals[8] = inr(-totalLegal);
  totals[19] = inr(totalTds);
  lines.push(totals.map(q).join(","));
  return lines.join("\r\n") + "\r\n";
}

// --- HTML ---------------------------------------------------------------------
// Widths identify columns in Tally's HTML; spacer cells are 4px wide.
const WIDTHS = [77, 275, 80, 80, 80, 220, 60, 98, 102, 93, 71, 76, 76, 76, 71, 71, 60, 93, 93, 76];

function esc(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function htmlRow(cells, { bold = false } = {}) {
  const tds = cells
    .map((c, i) => {
      const align = i >= 6 ? " ALIGN=RIGHT" : "";
      const text = c === "" ? "" : esc(c);
      const inner = bold && text ? `<B>${text}</B>` : text;
      return `<TD WIDTH=${WIDTHS[i]}${align}>${inner}</TD><TD WIDTH=4>&nbsp;</TD>`;
    })
    .join("");
  return `<TR>${tds}</TR>`;
}

function htmlLedger() {
  const sign = (n) => (n > 0 ? `+${inr(n)}` : inr(n));
  const rows = [];
  rows.push(htmlRow(LEGAL_HEADERS, { bold: true }));
  for (const [date, part, supplier, vtype, vno, narr, amt, tds] of LEGAL_ROWS) {
    const cols = new Array(20).fill("");
    cols[0] = date;
    cols[1] = part;
    cols[2] = supplier;
    cols[3] = vtype;
    cols[4] = vno;
    cols[5] = narr;
    cols[7] = vtype === "Journal" ? "" : sign(-(amt - (tds ?? 0)));
    cols[8] = sign(amt); // HTML shows ledger debits as positive
    if (tds) {
      if (vtype === "Journal") cols[9] = sign(-(amt - tds));
      cols[19] = sign(-tds); // TDS credit shown as negative
    }
    rows.push(htmlRow(cols));
  }
  return `<HTML>
<HEAD>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-16">
<TITLE>Legal &amp; Professional Expenses</TITLE>
</HEAD>
<BODY>
<TABLE WIDTH=1297 BORDER=0 CELLSPACING=0 CELLPADDING=0>
<TR><TD WIDTH=1297 ALIGN=CENTER><B>${esc(COMPANY)}</B></TD></TR>
<TR><TD WIDTH=1297 ALIGN=CENTER>Legal &amp; Professional Expenses</TD></TR>
<TR><TD WIDTH=1297 ALIGN=CENTER>${PERIOD}</TD></TR>
</TABLE>
<TABLE WIDTH=1297 BORDER=0 CELLSPACING=0 CELLPADDING=0>
${rows.join("\n")}
</TABLE>
</BODY>
</HTML>
`;
}

// ---------------------------------------------------------------------------
// Consolidation: three ledger account exports (Tally "Ledger Vouchers")
// ---------------------------------------------------------------------------
const LEDGERS = {
  "Audit Fees": [
    ["3-May-25", "Placeholder & Co. Chartered Accountants", "Purchase", 27, 60000, 0],
    ["14-Nov-25", "Placeholder & Co. Chartered Accountants", "Purchase", 95, 35000, 0],
    ["28-Feb-26", "Example Internal Audit LLP", "Purchase", 126, 22000, 0],
    ["31-Mar-26", "Audit Fees Payable", "Journal", 142, 75000, 0],
  ],
  "Bank Charges": [
    ["30-Apr-25", "Example Bank Ltd. - Current A/c", "Payment", 18, 354, 0],
    ["31-May-25", "Example Bank Ltd. - Current A/c", "Payment", 33, 236, 0],
    ["30-Jun-25", "Example Bank Ltd. - Current A/c", "Payment", 47, 590, 0],
    ["15-Sep-25", "Example Bank Ltd. - Current A/c", "Receipt", 76, 0, 118],
    ["31-Dec-25", "Example Bank Ltd. - Current A/c", "Payment", 109, 472, 0],
    ["31-Mar-26", "Example Bank Ltd. - Current A/c", "Payment", 140, 413, 0],
  ],
  "Office Rent": [
    ["1-Apr-25", "Sample Properties LLP", "Journal", 2, 85000, 0],
    ["1-Jul-25", "Sample Properties LLP", "Journal", 55, 85000, 0],
    ["1-Oct-25", "Sample Properties LLP", "Journal", 81, 89250, 0],
    ["20-Nov-25", "Sample Properties LLP", "Journal", 98, 0, 4250],
    ["1-Jan-26", "Sample Properties LLP", "Journal", 112, 89250, 0],
  ],
};

function ledgerSheet(ledger, rows) {
  const aoa = [
    [COMPANY],
    ["Plot 0, Example Industrial Estate, Sample City"],
    [ledger],
    ["Ledger Account"],
    [PERIOD],
    [],
    ["Date", "Particulars", "Vch Type", "Vch No.", "Debit", "Credit"],
  ];
  for (const [date, part, vtype, vno, dr, cr] of rows) {
    aoa.push([date, part, vtype, vno, dr || "", cr || ""]);
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = [{ wch: 11 }, { wch: 40 }, { wch: 10 }, { wch: 8 }, { wch: 12 }, { wch: 12 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Ledger");
  return wb;
}

fs.mkdirSync(path.join(outDir, "consolidation"), { recursive: true });

const ascii = asciiLedger();
fs.writeFileSync(path.join(outDir, "legal-professional-expenses.txt"), utf16leWithBom(ascii));
fs.writeFileSync(path.join(outDir, "legal-professional-expenses.html"), utf16leWithBom(htmlLedger()));

XLSX.writeFile(ledgerSheet("Audit Fees", LEDGERS["Audit Fees"]), path.join(outDir, "consolidation", "Audit Fees.xlsx"));
XLSX.writeFile(ledgerSheet("Bank Charges", LEDGERS["Bank Charges"]), path.join(outDir, "consolidation", "Bank Charges.xlsx"));
XLSX.writeFile(ledgerSheet("Office Rent", LEDGERS["Office Rent"]), path.join(outDir, "consolidation", "Office Rent.xls"), { bookType: "biff8" });

console.log("samples written to", outDir);
