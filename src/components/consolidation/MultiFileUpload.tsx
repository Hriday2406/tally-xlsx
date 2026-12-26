import { useRef, useState } from "react";
import { ArrowUpFromLine, FileText } from "lucide-react";
import { cn } from "@/lib/utils";

interface MultiFileUploadProps {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
}

const ACCEPTED_EXTS = ["txt", "html", "htm", "xls", "xlsx"];

function isAccepted(file: File) {
  const ext = file.name.split(".").pop()?.toLowerCase();
  return ext ? ACCEPTED_EXTS.includes(ext) : false;
}

export function MultiFileUpload({ onFiles, disabled }: MultiFileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleFiles(fileList: FileList) {
    const valid = Array.from(fileList).filter((f) => {
      if (!isAccepted(f)) {
        alert(
          `"${f.name}" is not supported. Upload .txt, .html, .htm, .xls, or .xlsx files.`,
        );
        return false;
      }
      return true;
    });
    if (valid.length) onFiles(valid);
  }

  return (
    <div
      data-interactive
      className={cn(
        "group relative flex flex-col items-center justify-center gap-5 border border-dashed px-6 py-14 sm:py-20 cursor-pointer transition-colors select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]",
        dragging
          ? "border-[var(--primary)] bg-[var(--primary-soft)]"
          : "border-[var(--border-strong)] bg-transparent hover:border-[var(--primary)]",
        disabled && "pointer-events-none opacity-40",
      )}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label="Choose ledger files"
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        inputRef.current?.click();
      }}
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
      }}
    >
      <Corner className="top-0 left-0" />
      <Corner className="top-0 right-0 rotate-90" />
      <Corner className="bottom-0 right-0 rotate-180" />
      <Corner className="bottom-0 left-0 -rotate-90" />

      <div
        className={cn(
          "flex h-14 w-14 items-center justify-center border transition-colors",
          dragging
            ? "border-[var(--primary)] text-[var(--primary)]"
            : "border-[var(--secondary)]/40 text-[var(--secondary)] group-hover:border-[var(--primary)] group-hover:text-[var(--primary)]",
        )}
      >
        {dragging ? (
          <FileText className="h-6 w-6" strokeWidth={1.25} />
        ) : (
          <ArrowUpFromLine className="h-6 w-6" strokeWidth={1.25} />
        )}
      </div>

      <div className="text-center space-y-2.5">
        <p className="text-base text-[var(--fg)]">
          <span className="serif-italic text-xl">Drop</span>{" "}
          <span className="uppercase tracking-[0.18em] text-[13px]">
            multiple ledger files here
          </span>
        </p>
        <p className="mono text-[11px] uppercase tracking-[0.24em] text-[var(--secondary)]">
          .txt<span className="mx-2 text-[var(--muted-dim)]">/</span>.html
          <span className="mx-2 text-[var(--muted-dim)]">/</span>.xls
          <span className="mx-2 text-[var(--muted-dim)]">/</span>.xlsx
        </p>
      </div>

      <p className="micro-label">Click, or drag & drop · multiple files OK</p>

      <input
        ref={inputRef}
        type="file"
        accept=".txt,.html,.htm,.xls,.xlsx"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}

function Corner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute h-3 w-3 border-t border-l border-[var(--primary)]/80 pointer-events-none",
        className,
      )}
    />
  );
}
