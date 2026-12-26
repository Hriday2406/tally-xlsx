import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface MetaFieldsProps {
  companyName: string;
  auditPeriod: string;
  ledgerName: string;
  onChange: (
    field: "companyName" | "auditPeriod" | "ledgerName",
    value: string,
  ) => void;
}

export function MetaFields({
  companyName,
  auditPeriod,
  ledgerName,
  onChange,
}: MetaFieldsProps) {
  return (
    <div className="grid grid-cols-1 gap-8 sm:grid-cols-3 sm:gap-6">
      <Field label="Company Name" id="companyName">
        <Input
          id="companyName"
          placeholder="e.g. ABC Pvt Ltd"
          value={companyName}
          onChange={(e) => onChange("companyName", e.target.value)}
        />
      </Field>
      <Field label="Audit Period" id="auditPeriod" hint="Auto-filled when found">
        <Input
          id="auditPeriod"
          placeholder="01.04.2025 to 31.03.2026"
          value={auditPeriod}
          onChange={(e) => onChange("auditPeriod", e.target.value)}
        />
      </Field>
      <Field label="Ledger Name" id="ledgerName">
        <Input
          id="ledgerName"
          placeholder="Legal & Professional Expenses"
          value={ledgerName}
          onChange={(e) => onChange("ledgerName", e.target.value)}
        />
      </Field>
    </div>
  );
}

function Field({
  label,
  id,
  hint,
  children,
}: {
  label: string;
  id: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && (
        <p className="mono text-[10px] uppercase tracking-[0.22em] text-[var(--secondary)]/70">
          {hint}
        </p>
      )}
    </div>
  );
}
