import { useState } from "react";
import { Check, Download, Loader2, RotateCcw } from "lucide-react";
import { FileUpload } from "@/components/FileUpload";
import { MetaFields } from "@/components/MetaFields";
import { DataPreview } from "@/components/DataPreview";
import { CursorGlow } from "@/components/CursorGlow";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ConsolidationTab } from "@/components/consolidation/ConsolidationTab";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { parseFile } from "@/lib/parsers";
import type { ParseResult } from "@/lib/parsers";
import { cn } from "@/lib/utils";

type AppState = "idle" | "parsed" | "generating" | "done";
type ActiveTab = "single" | "consolidation";

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("single");

  // Single-ledger state
  const [state, setState] = useState<AppState>("idle");
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [auditPeriod, setAuditPeriod] = useState("");
  const [ledgerName, setLedgerName] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    setError(null);
    try {
      const result = await parseFile(file);
      if (!result.rows.length) {
        setError("No data rows found. Check the file is a valid Tally export.");
        return;
      }
      setParseResult(result);
      setAuditPeriod(result.auditPeriod);
      setLedgerName(result.ledgerName);
      setState("parsed");
    } catch (e) {
      setError(
        "Failed to parse file. Make sure it is a Tally ASCII or HTML export.",
      );
      console.error(e);
    }
  }

  function handleMetaChange(
    field: "companyName" | "auditPeriod" | "ledgerName",
    value: string,
  ) {
    if (field === "companyName") setCompanyName(value);
    if (field === "auditPeriod") setAuditPeriod(value);
    if (field === "ledgerName") setLedgerName(value);
  }

  async function handleGenerate() {
    if (!parseResult) return;
    setState("generating");
    try {
      // ExcelJS is large, so it loads only when a workpaper is generated.
      const { generateExcel, downloadBlob } = await import(
        "@/lib/excel/generate"
      );
      const blob = await generateExcel({
        rows: parseResult.rows,
        companyName,
        auditPeriod,
        ledgerName,
        tdsLabel: parseResult.tdsLabel,
      });
      const safeName = (fileName || companyName || "output").replace(
        /[^a-z0-9_\- ]/gi,
        "_",
      );
      downloadBlob(blob, `${safeName}.xlsx`);
      setState("done");
    } catch (e) {
      setError("Excel generation failed. Please try again.");
      setState("parsed");
      console.error(e);
    }
  }

  function handleReset() {
    setState("idle");
    setParseResult(null);
    setCompanyName("");
    setAuditPeriod("");
    setLedgerName("");
    setFileName("");
    setError(null);
  }

  const showSteps = state !== "idle";

  return (
    <>
      <div className="grid-bg" aria-hidden="true" />
      <CursorGlow />

      <div className="relative mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-12">
        {/* Header */}
        <header className="sticky top-0 z-20 -mx-5 sm:-mx-8 lg:-mx-12 px-5 sm:px-8 lg:px-12 backdrop-blur-md bg-[color:var(--bg)]/70 hairline-b">
          <div className="flex items-center justify-between h-16">
            <a
              href="#"
              className="inline-flex items-baseline gap-0 select-none"
            >
              <span className="serif-italic text-2xl text-[var(--fg)]">
                Tally
              </span>
              <span className="serif-italic text-2xl text-[var(--primary)] mx-0.5">
                /
              </span>
              <span className="serif-italic text-2xl text-[var(--fg)]">
                xlsx
              </span>
            </a>

            <div className="flex items-center gap-2">
              {activeTab === "single" && showSteps && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleReset}
                  className="gap-1.5"
                >
                  <RotateCcw strokeWidth={1.5} />
                  Reset
                </Button>
              )}
              <ThemeToggle />
            </div>
          </div>
        </header>

        {/* Hero */}
        <section className="animate-rise py-16 sm:py-24 lg:py-32 hairline-b">
          <p className="micro-label mb-6">A01 · Utility</p>
          <h1 className="serif text-[clamp(38px,7.5vw,104px)] leading-[0.95] tracking-[-0.02em] text-[var(--fg)] max-w-5xl">
            Formatted audit{" "}
            <span className="serif-italic text-[var(--primary)]">
              workpapers
            </span>
            ,<br className="hidden sm:block" /> from raw Tally exports.
          </h1>
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-6 sm:items-end">
            <p className="max-w-xl text-base text-[var(--fg-dim)] leading-relaxed">
              Drop a Tally ASCII or HTML export. Get a pixel-perfect{" "}
              <span className="mono text-[var(--secondary)]">.xlsx</span>{" "}
              workpaper — dark-blue headers, accounting format, SUBTOTAL + SUM
              formulas, Calibri 11pt.
            </p>
            <p className="mono text-[11px] uppercase tracking-[0.3em] text-[var(--muted)]">
              <span className="text-[var(--secondary)]">v·0.1</span>
              <span className="mx-2 text-[var(--muted-dim)]">//</span>
              no-upload · browser-only
            </p>
          </div>
        </section>

        {/* Tab switcher */}
        <div className="mt-12 mb-0 flex items-center justify-between border-b border-[var(--border)] pb-0">
          <div className="flex p-1 gap-0.5 border border-[var(--border-strong)] backdrop-blur-md bg-[color:var(--bg)]/60 -mb-px">
            <TabButton
              active={activeTab === "single"}
              onClick={() => setActiveTab("single")}
              label="Single Ledger"
              sublabel="Format one export"
            />
            <TabButton
              active={activeTab === "consolidation"}
              onClick={() => setActiveTab("consolidation")}
              label="Consolidation"
              sublabel="Merge multiple ledgers"
            />
          </div>
        </div>

        {/* Main content */}
        <main>
          {/* Both tabs stay mounted so switching keeps their files and details. */}
          <div hidden={activeTab !== "single"}>
            <div className="py-12 sm:py-16">
              <StepRow
                index="01"
                title="Upload Export"
                desc="Tally ASCII or HTML. Parsed in-browser — nothing leaves your device."
                badge={
                  parseResult && (
                    <Badge variant="primary" className="gap-1.5">
                      <Check className="h-3 w-3" strokeWidth={2} />
                      <span className="truncate max-w-[160px]">
                        {parseResult.fileName}
                      </span>
                      <span className="text-[var(--primary)]/60">·</span>
                      <span>{parseResult.rows.length} rows</span>
                    </Badge>
                  )
                }
              >
                {state === "idle" ? (
                  <FileUpload onFile={handleFile} />
                ) : (
                  <div className="flex items-center gap-4 border border-[var(--border)] px-5 py-4">
                    <div className="flex h-11 w-11 items-center justify-center border border-[var(--primary)]/40 bg-[var(--primary-soft)]">
                      <Check
                        className="h-4 w-4 text-[var(--primary)]"
                        strokeWidth={2}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[15px] text-[var(--fg)] truncate">
                        {parseResult?.fileName}
                      </p>
                      <p className="mono text-[11px] uppercase tracking-[0.2em] text-[var(--secondary)] mt-1">
                        {parseResult?.rows.length} rows parsed
                      </p>
                    </div>
                  </div>
                )}
                {parseResult?.notes.map((note) => (
                  <p
                    key={note}
                    className="mt-3 border border-[var(--border)] px-4 py-3 text-[14px] text-[var(--fg-dim)]"
                  >
                    {note}
                  </p>
                ))}
                {error && (
                  <p className="mt-3 border border-[var(--destructive)]/40 bg-transparent px-4 py-3 text-[13px] uppercase tracking-wider text-[var(--destructive)]">
                    {error}
                  </p>
                )}
              </StepRow>

              {showSteps && (
                <>
                  <StepRow
                    index="02"
                    title="Workpaper Details"
                    desc="Company, audit period, and ledger name — written to the sheet header."
                  >
                    <MetaFields
                      companyName={companyName}
                      auditPeriod={auditPeriod}
                      ledgerName={ledgerName}
                      onChange={handleMetaChange}
                    />
                  </StepRow>

                  {parseResult && (
                    <StepRow
                      index="03"
                      title="Preview"
                      desc="Sanity-check the parse before export."
                    >
                      <DataPreview
                        rows={parseResult.rows}
                        amountLabel={ledgerName}
                        tdsLabel={parseResult.tdsLabel}
                      />
                    </StepRow>
                  )}

                  <StepRow
                    index="04"
                    title="Generate"
                    desc="One click, one file. Formulas, formats, and layout locked to the template."
                  >
                    <div className="flex flex-col gap-4">
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="fileName" className="micro-label">File name</label>
                        <div className="flex items-center border border-[var(--border)] bg-transparent">
                          <input
                            id="fileName"
                            type="text"
                            value={fileName}
                            onChange={(e) => setFileName(e.target.value)}
                            placeholder={`${companyName || "output"}`}
                            className="flex-1 bg-transparent px-4 py-2.5 text-[14px] text-[var(--fg)] placeholder:text-[var(--muted)] outline-none font-mono"
                          />
                          <span className="mono text-[12px] text-[var(--secondary)] pr-4">
                            .xlsx
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 border border-[var(--border)] p-5 sm:p-6">
                        <div className="space-y-2">
                          <p className="text-[15px] text-[var(--fg)]">
                            Export as{" "}
                            <span className="mono bg-[var(--secondary-soft)] border border-[var(--secondary)]/30 px-1.5 py-0.5 text-[var(--secondary)]">
                              .xlsx
                            </span>
                          </p>
                          <p className="mono text-[11px] uppercase tracking-[0.18em] text-[var(--secondary)]/80">
                            Dark blue headers · Accounting format · SUBTOTAL +
                            SUM · Calibri 11
                          </p>
                        </div>
                        <Button
                          onClick={handleGenerate}
                          disabled={state === "generating"}
                          size="lg"
                          className="shrink-0"
                        >
                          {state === "generating" ? (
                            <>
                              <Loader2
                                className="animate-spin"
                                strokeWidth={1.5}
                              />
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
                        File downloaded · reset to start another
                      </p>
                    )}
                  </StepRow>
                </>
              )}
            </div>
          </div>
          <div hidden={activeTab !== "consolidation"}>
            <ConsolidationTab />
          </div>
        </main>

        {/* Footer */}
        <footer className="hairline-t py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <p className="mono text-[11px] uppercase tracking-[0.24em] text-[var(--secondary)]">
            Tally<span className="text-[var(--primary)]">/</span>xlsx · Audit
            Workpaper Formatter
          </p>
          <p className="mono text-[11px] uppercase tracking-[0.24em] text-[var(--muted-dim)]">
            © 2026 · Built for auditors
          </p>
        </footer>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Tab button                                                          */
/* ------------------------------------------------------------------ */

function TabButton({
  active,
  onClick,
  label,
  sublabel,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  sublabel: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex flex-col gap-0.5 px-5 py-3 text-left transition-all duration-200 select-none",
        active
          ? "bg-[var(--primary)] text-[var(--primary-contrast)]"
          : "text-[var(--muted)] hover:text-[var(--fg-dim)] hover:bg-[color:var(--bg)]/80",
      )}
    >
      <span className="text-[14px] font-medium leading-none">{label}</span>
      <span
        className={cn(
          "mono text-[10px] uppercase tracking-[0.22em] transition-colors duration-200",
          active ? "text-[var(--primary-contrast)]/65" : "text-[var(--muted)]",
        )}
      >
        {sublabel}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Step row (single-ledger tab)                                        */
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
