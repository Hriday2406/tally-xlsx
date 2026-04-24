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
  fileName: string;
}
