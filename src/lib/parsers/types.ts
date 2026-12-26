export interface TallyRow {
  date: Date;
  particulars: string;
  voucherType: string;
  voucherNo: string;
  narration: string;
  legalAmount: number;
  tdsAmount: number | null; // null → write ' ' in Excel
}

export interface ParseResult {
  rows: TallyRow[];
  ledgerName: string;
  auditPeriod: string;
  /** Heading of the TDS column, when the export has one. */
  tdsLabel: string;
  /** Things the user should check, e.g. rows that were left out. */
  notes: string[];
  fileName: string;
}
