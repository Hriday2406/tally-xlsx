export interface ConsolidatedRow {
  date: Date;
  particulars: string;
  voucherType: string;
  voucherNo: string;
  narration: string;
  debit: number;
  credit: number;
  ledgerName: string;
}

export type LedgerFileStatus = "pending" | "parsing" | "parsed" | "error";

export interface LedgerFile {
  id: string;
  file: File;
  ledgerName: string;
  rowCount: number;
  rows: ConsolidatedRow[];
  error?: string;
  notes?: string[];
  status: LedgerFileStatus;
}

export interface ConsolidationOptions {
  ledgerFiles: LedgerFile[];
  companyName: string;
  auditPeriod: string;
}
