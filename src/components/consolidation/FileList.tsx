import { X, Loader2, Check, AlertCircle } from "lucide-react";
import type { LedgerFile } from "@/lib/consolidation/types";
import { cn } from "@/lib/utils";

interface FileListProps {
  files: LedgerFile[];
  onRemove: (id: string) => void;
  onRenameLedger: (id: string, name: string) => void;
}

export function FileList({ files, onRemove, onRenameLedger }: FileListProps) {
  return (
    <div className="border border-[var(--border)] divide-y divide-[var(--border)]">
      {files.map((lf) => (
        <div
          key={lf.id}
          className="flex items-center gap-4 px-4 py-3 sm:px-5 sm:py-4"
        >
          {/* Status icon */}
          <div
            className={cn(
              "shrink-0 flex h-8 w-8 items-center justify-center border",
              lf.status === "parsed" &&
                "border-[var(--primary)]/40 bg-[var(--primary-soft)] text-[var(--primary)]",
              lf.status === "parsing" &&
                "border-[var(--secondary)]/30 text-[var(--secondary)]",
              lf.status === "error" &&
                "border-[var(--destructive)]/40 text-[var(--destructive)]",
              lf.status === "pending" &&
                "border-[var(--border-strong)] text-[var(--muted)]",
            )}
          >
            {lf.status === "parsing" && (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
            )}
            {lf.status === "parsed" && (
              <Check className="h-4 w-4" strokeWidth={2} />
            )}
            {lf.status === "error" && (
              <AlertCircle className="h-4 w-4" strokeWidth={1.5} />
            )}
            {lf.status === "pending" && (
              <span className="text-[10px] mono">…</span>
            )}
          </div>

          {/* Ledger name input + filename */}
          <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2 sm:items-center">
            <div className="min-w-0">
              <input
                type="text"
                value={lf.ledgerName}
                onChange={(e) => onRenameLedger(lf.id, e.target.value)}
                className="w-full bg-transparent text-[14px] text-[var(--fg)] outline-none border-b border-transparent focus:border-[var(--primary)] transition-colors pb-0.5 placeholder:text-[var(--muted)] font-medium"
                placeholder="Ledger name"
              />
              <p className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--muted)] mt-1 truncate">
                {lf.file.name}
                {lf.status === "parsed" && (
                  <span className="ml-2 text-[var(--secondary)]">
                    · {lf.rowCount} rows
                  </span>
                )}
                {lf.status === "error" && (
                  <span
                    className="ml-2 text-[var(--destructive)]"
                    title={lf.error}
                  >
                    · {lf.error ?? "parse error"}
                  </span>
                )}
              </p>
              {lf.notes?.map((note) => (
                <p key={note} className="mt-1 text-[13px] text-[var(--fg-dim)]">
                  {note}
                </p>
              ))}
            </div>
          </div>

          {/* Remove */}
          <button
            onClick={() => onRemove(lf.id)}
            className="shrink-0 flex h-7 w-7 items-center justify-center text-[var(--muted)] hover:text-[var(--fg)] transition-colors"
            aria-label="Remove file"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      ))}
    </div>
  );
}
