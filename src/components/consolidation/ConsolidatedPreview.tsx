import type { ConsolidatedRow } from "@/lib/consolidation/types";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface ConsolidatedPreviewProps {
  rows: ConsolidatedRow[];
  maxRows?: number;
}

function formatDate(d: Date): string {
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
}

function formatMonth(d: Date): string {
  return d.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
}

function fmt(n: number): string {
  if (n === 0) return "—";
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function computeBalance(rows: ConsolidatedRow[]): number[] {
  const balances: number[] = [];
  let running = 0;
  let prevLedger = "";
  for (const row of rows) {
    const closing = row.debit !== 0 ? row.debit : -row.credit;
    if (row.ledgerName !== prevLedger) {
      running = closing;
    } else {
      running += closing;
    }
    balances.push(running);
    prevLedger = row.ledgerName;
  }
  return balances;
}

export function ConsolidatedPreview({
  rows,
  maxRows = 10,
}: ConsolidatedPreviewProps) {
  const preview = rows.slice(0, maxRows);
  const balances = computeBalance(rows).slice(0, maxRows);

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <p className="micro-label">Preview · first {maxRows} rows</p>
        <p className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--secondary)]">
          <span className="text-[var(--fg)]">{rows.length}</span> rows total
        </p>
      </div>
      <div className="border border-[var(--border)] overflow-hidden overflow-x-auto max-h-[520px] overflow-y-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Month</TableHead>
              <TableHead>Doc No</TableHead>
              <TableHead>Ledger Name</TableHead>
              <TableHead>Particulars</TableHead>
              <TableHead className="text-right">Debit</TableHead>
              <TableHead className="text-right">Credit</TableHead>
              <TableHead className="text-right">Closing</TableHead>
              <TableHead className="text-right">Balance</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {preview.map((row, i) => {
              const closing = row.debit !== 0 ? row.debit : -row.credit;
              return (
                <TableRow key={i}>
                  <TableCell className="mono text-[13px]">
                    {formatDate(row.date)}
                  </TableCell>
                  <TableCell className="mono text-[12px] uppercase tracking-wider text-[var(--secondary)]">
                    {formatMonth(row.date)}
                  </TableCell>
                  <TableCell className="mono text-[13px] text-[var(--fg-dim)]">
                    {row.voucherNo || "—"}
                  </TableCell>
                  <TableCell className="max-w-[160px] truncate text-sm font-medium">
                    {row.ledgerName}
                  </TableCell>
                  <TableCell className="max-w-[160px] truncate text-sm">
                    {row.particulars || "—"}
                  </TableCell>
                  <TableCell className="mono text-[13px] text-right">
                    {fmt(row.debit)}
                  </TableCell>
                  <TableCell className="mono text-[13px] text-right">
                    {fmt(row.credit)}
                  </TableCell>
                  <TableCell className="mono text-[13px] text-right">
                    {fmt(closing)}
                  </TableCell>
                  <TableCell className="mono text-[13px] text-right">
                    {fmt(balances[i])}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {rows.length > maxRows && (
        <p className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">
          Showing first {maxRows} of {rows.length} rows
        </p>
      )}
    </div>
  );
}
