import { useState, useRef, forwardRef } from "react";
import { Check, Download, Loader2, Plus } from "lucide-react";
import { MultiFileUpload } from "./MultiFileUpload";
import { FileList } from "./FileList";
import { ConsolidatedPreview } from "./ConsolidatedPreview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  parseFileForConsolidation,
  extractLedgerName,
  consolidateAndSort,
} from "@/lib/consolidation/parse";
import type { LedgerFile, ConsolidatedRow } from "@/lib/consolidation/types";

function genId(): string {
  return Math.random().toString(36).slice(2, 10);
}

type TabState = "idle" | "loaded" | "generating" | "done";

export function ConsolidationTab() {
  const [state, setState] = useState<TabState>("idle");
  const [ledgerFiles, setLedgerFiles] = useState<LedgerFile[]>([]);
  const [companyName, setCompanyName] = useState("");
  const [auditPeriod, setAuditPeriod] = useState("");
  const [error, setError] = useState<string | null>(null);
  const addFileInputRef = useRef<HTMLInputElement>(null);

  async function addFiles(files: File[]) {
    // Adding the same file twice would double its amounts.
    const fileKey = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;
    const known = new Set(ledgerFiles.map((lf) => fileKey(lf.file)));
    const fresh = files.filter((f) => !known.has(fileKey(f)));
    const repeated = files.filter((f) => known.has(fileKey(f)));
    setError(
      repeated.length
        ? `Already added: ${repeated.map((f) => f.name).join(", ")}`
        : null,
    );
    if (!fresh.length) return;

    const newEntries: LedgerFile[] = fresh.map((file) => ({
      id: genId(),
      file,
      ledgerName: extractLedgerName(file.name),
      rowCount: 0,
      rows: [],
      status: "parsing" as const,
    }));

    setLedgerFiles((prev) => [...prev, ...newEntries]);
    setState("loaded");

    // Parse in batches of 10 — lets the UI update between batches
    // and prevents the main thread from freezing on large file sets.
    const BATCH = 10;

    for (let start = 0; start < newEntries.length; start += BATCH) {
      const batch = newEntries.slice(start, start + BATCH);
      const settled = await Promise.allSettled(
        batch.map((entry) =>
          parseFileForConsolidation(entry.file, entry.ledgerName),
        ),
      );

      const batchResults = settled.map((result, i) => {
        const entry = batch[i];
        if (result.status === "fulfilled") {
          return { id: entry.id, ledger: result.value };
        } else {
          const reason = result.reason;
          return {
            id: entry.id,
            error: reason instanceof Error ? reason.message : String(reason),
          };
        }
      });

      const period = batchResults.find((r) => r.ledger?.auditPeriod)?.ledger
        ?.auditPeriod;
      if (period) setAuditPeriod((prev) => prev || period);

      // Flush parsed batch to UI immediately so progress is visible
      setLedgerFiles((prev) => {
        const updated = [...prev];
        batchResults.forEach(({ id, ledger, error }) => {
          const idx = updated.findIndex((f) => f.id === id);
          if (idx === -1) return;
          if (ledger) {
            const mapped = ledger.rows.map((r) => ({
              ...r,
              ledgerName: updated[idx].ledgerName,
            }));
            updated[idx] = { ...updated[idx], rows: mapped, rowCount: mapped.length, notes: ledger.notes, status: "parsed" };
          } else {
            updated[idx] = { ...updated[idx], status: "error", error };
          }
        });
        return updated;
      });

      // Yield to the browser between batches to keep UI responsive
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  function removeFile(id: string) {
    setState(ledgerFiles.some((f) => f.id !== id) ? "loaded" : "idle");
    setLedgerFiles((prev) => prev.filter((f) => f.id !== id));
  }

  function renameLedger(id: string, name: string) {
    setState("loaded");
    setLedgerFiles((prev) =>
      prev.map((f) =>
        f.id === id
          ? {
              ...f,
              ledgerName: name,
              rows: f.rows.map((r) => ({ ...r, ledgerName: name })),
            }
          : f,
      ),
    );
  }

  function buildConsolidated(): ConsolidatedRow[] {
    const parsedFiles = ledgerFiles.filter((f) => f.status === "parsed");
    return consolidateAndSort(parsedFiles);
  }

  async function handleGenerate() {
    const rows = buildConsolidated();
    if (!rows.length) {
      setError("No parsed rows to export. Check that files loaded correctly.");
      return;
    }
    setState("generating");
    setError(null);
    try {
      // ExcelJS is large, so it loads only when a workpaper is generated.
      const { generateConsolidatedExcel, downloadBlob } = await import(
        "@/lib/consolidation/generate"
      );
      const blob = await generateConsolidatedExcel({ rows, companyName, auditPeriod });
      const safeName = (companyName || "formatted_output").replace(/[^a-z0-9_\- ]/gi, "_");
      downloadBlob(blob, `${safeName}.xlsx`);
      setState("done");
    } catch (e) {
      setError("Excel generation failed. Please try again.");
      setState("loaded");
      console.error(e);
    }
  }

  function handleReset() {
    setState("idle");
    setLedgerFiles([]);
    setCompanyName("");
    setAuditPeriod("");
    setError(null);
  }

  const parsedFiles = ledgerFiles.filter((f) => f.status === "parsed");
  const totalRows = parsedFiles.reduce((s, f) => s + f.rowCount, 0);
  const canGenerate =
    parsedFiles.length > 0 && ledgerFiles.every((f) => f.status !== "parsing");

  const previewRows = buildConsolidated();

  return (
    <div className="py-12 sm:py-16 space-y-0">
      {/* Step 01 — Upload */}
      <StepRow
        index="01"
        title="Upload Ledgers"
        desc="Upload one or more Tally ledger exports. Ledger names are auto-detected from filenames and are editable."
        badge={
          parsedFiles.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 border border-[var(--primary)]/40 bg-[var(--primary-soft)] px-2.5 py-1 text-[12px] mono uppercase tracking-wider text-[var(--primary)]">
              <Check className="h-3 w-3" strokeWidth={2} />
              {parsedFiles.length} file{parsedFiles.length !== 1 ? "s" : ""} ·{" "}
              {totalRows} rows
            </span>
          ) : undefined
        }
      >
        {state === "idle" ? (
          <MultiFileUpload onFiles={addFiles} />
        ) : (
          <div className="space-y-4">
            <FileList
              files={ledgerFiles}
              onRemove={removeFile}
              onRenameLedger={renameLedger}
            />
            <button
              onClick={() => addFileInputRef.current?.click()}
              className="flex items-center gap-2 text-[13px] uppercase tracking-[0.18em] text-[var(--secondary)] hover:text-[var(--fg)] transition-colors"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              Add more files
            </button>
            <HiddenFileInput ref={addFileInputRef} onFiles={addFiles} />
          </div>
        )}
        {error && (
          <p className="mt-3 border border-[var(--destructive)]/40 px-4 py-3 text-[13px] uppercase tracking-wider text-[var(--destructive)]">
            {error}
          </p>
        )}
      </StepRow>

      {/* Step 02 — Workpaper Details */}
      {state !== "idle" && (
        <StepRow
          index="02"
          title="Workpaper Details"
          desc="Company and audit period written to the sheet header."
        >
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="c-companyName">Company Name</Label>
              <Input
                id="c-companyName"
                placeholder="e.g. ABC Pvt Ltd"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-auditPeriod">Audit Period</Label>
              <Input
                id="c-auditPeriod"
                placeholder="01.04.2025 to 31.03.2026"
                value={auditPeriod}
                onChange={(e) => setAuditPeriod(e.target.value)}
              />
            </div>
          </div>
        </StepRow>
      )}

      {/* Step 03 — Preview */}
      {state !== "idle" && previewRows.length > 0 && (
        <StepRow
          index="03"
          title="Preview"
          desc="Sorted by ledger name, then date. Balance column resets per ledger."
        >
          <ConsolidatedPreview rows={previewRows} />
        </StepRow>
      )}

      {/* Step 04 — Generate */}
      {state !== "idle" && (
        <StepRow
          index="04"
          title="Generate"
          desc="All ledgers in one consolidated workpaper — sorted, formatted, formulas included."
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 border border-[var(--border)] p-5 sm:p-6">
            <div className="space-y-2">
              <p className="text-[15px] text-[var(--fg)]">
                Export as{" "}
                <span className="mono bg-[var(--secondary-soft)] border border-[var(--secondary)]/30 px-1.5 py-0.5 text-[var(--secondary)]">
                  {(companyName || "formatted_output").replace(/[^a-z0-9_\- ]/gi, "_")}.xlsx
                </span>
              </p>
              <p className="mono text-[11px] uppercase tracking-[0.18em] text-[var(--secondary)]/80">
                {parsedFiles.length} ledger{parsedFiles.length !== 1 ? "s" : ""}{" "}
                · {totalRows} rows · Alphabetical sort · Balance reset per
                ledger
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              {state === "done" && (
                <Button variant="ghost" size="lg" onClick={handleReset}>
                  Process Another Set
                </Button>
              )}
              <Button
                onClick={handleGenerate}
                disabled={!canGenerate || state === "generating"}
                size="lg"
              >
                {state === "generating" ? (
                  <>
                    <Loader2 className="animate-spin" strokeWidth={1.5} />
                    Generating
                  </>
                ) : (
                  <>
                    <Download strokeWidth={1.5} />
                    Download Excel
                  </>
                )}
              </Button>
            </div>
          </div>
          {state === "done" && (
            <p className="mt-4 flex items-center gap-2 text-[13px] uppercase tracking-[0.18em] text-[var(--secondary)]">
              <Check className="h-4 w-4" strokeWidth={2} />
              File downloaded · {(companyName || "formatted_output").replace(/[^a-z0-9_\- ]/gi, "_")}.xlsx
            </p>
          )}
        </StepRow>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Hidden file input for "Add more files"                              */
/* ------------------------------------------------------------------ */

const HiddenFileInput = forwardRef<
  HTMLInputElement,
  { onFiles: (files: File[]) => void }
>(({ onFiles }, ref) => (
  <input
    ref={ref}
    type="file"
    accept=".txt,.html,.htm,.xls,.xlsx"
    multiple
    className="hidden"
    onChange={(e) => {
      if (e.target.files?.length) {
        const valid = Array.from(e.target.files).filter((f) => {
          const ext = f.name.split(".").pop()?.toLowerCase();
          return ext
            ? ["txt", "html", "htm", "xls", "xlsx"].includes(ext)
            : false;
        });
        if (valid.length) onFiles(valid);
      }
      e.target.value = "";
    }}
  />
));
HiddenFileInput.displayName = "HiddenFileInput";

/* ------------------------------------------------------------------ */
/* Step row — same visual design as the single-ledger tab             */
/* ------------------------------------------------------------------ */

function StepRow({
  index,
  title,
  desc,
  badge,
  children,
}: {
  index: string;
  title: string;
  desc: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="animate-rise grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10 py-10 md:py-14 hairline-b last:border-b-0 rounded-sm backdrop-blur-[2px] bg-[color:var(--bg)]/60 px-4 md:px-6 -mx-4 md:-mx-6">
      <div className="md:col-span-4 lg:col-span-3 flex md:block items-baseline gap-4">
        <span
          aria-hidden="true"
          className="serif-italic text-[72px] md:text-[104px] leading-none select-none"
          style={{
            WebkitTextStroke: "1px var(--primary)",
            color: "transparent",
          }}
        >
          {index}
        </span>
        <div className="md:mt-4 space-y-2">
          <h2 className="serif text-2xl md:text-3xl text-[var(--fg)] leading-tight">
            {title}
          </h2>
          <p className="text-[15px] text-[var(--fg-dim)] leading-relaxed max-w-sm">
            {desc}
          </p>
          {badge && <div className="pt-2">{badge}</div>}
        </div>
      </div>
      <div className="md:col-span-8 lg:col-span-9">{children}</div>
    </section>
  );
}
