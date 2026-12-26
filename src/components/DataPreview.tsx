import type { TallyRow } from "@/lib/parsers/types";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface DataPreviewProps {
  rows: TallyRow[];
  amountLabel: string;
  tdsLabel: string;
}

function formatDate(d: Date): string {
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
}

function formatAmount(n: number | null): string {
  if (n === null) return "—";
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

export function DataPreview({ rows, amountLabel, tdsLabel }: DataPreviewProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <p className="micro-label">Preview · all rows</p>
        <p className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--secondary)]">
          <span className="text-[var(--fg)]">{rows.length}</span> rows total
        </p>
      </div>
      <div className="border border-[var(--border)] overflow-hidden max-h-[480px] overflow-y-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Particulars</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>No.</TableHead>
              <TableHead className="max-w-[220px]">Narration</TableHead>
              <TableHead className="text-right">{amountLabel || "Amount"}</TableHead>
              <TableHead className="text-right">{tdsLabel || "TDS"}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, i) => (
              <TableRow key={i}>
                <TableCell className="mono text-[13px]">
                  {formatDate(row.date)}
                </TableCell>
                <TableCell className="max-w-[180px] truncate text-sm">
                  {row.particulars || "—"}
                </TableCell>
                <TableCell className="text-[13px] uppercase tracking-wider text-[var(--secondary)]">
                  {row.voucherType}
                </TableCell>
                <TableCell className="mono text-[13px] text-[var(--fg-dim)]">
                  {row.voucherNo || "—"}
                </TableCell>
                <TableCell className="max-w-[240px] truncate text-sm text-[var(--muted)]">
                  {row.narration || "—"}
                </TableCell>
                <TableCell className="mono text-[13px] text-right">
                  {formatAmount(row.legalAmount)}
                </TableCell>
                <TableCell className="mono text-[13px] text-right">
                  {row.tdsAmount !== null ? (
                    formatAmount(row.tdsAmount)
                  ) : (
                    <span className="text-[var(--muted-dim)]">—</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
