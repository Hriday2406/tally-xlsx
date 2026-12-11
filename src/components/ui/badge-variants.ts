import { cva } from "class-variance-authority";

export const badgeVariants = cva(
  "group/badge inline-flex h-7 w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden border px-2.5 text-[11px] font-medium uppercase tracking-[0.14em] whitespace-nowrap transition-colors [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default:
          "border-[var(--secondary)] text-[var(--secondary)] bg-[var(--secondary-soft)]",
        secondary:
          "border-[var(--secondary)] text-[var(--secondary)] bg-[var(--secondary-soft)]",
        primary:
          "border-[var(--primary)] text-[var(--primary)] bg-[var(--primary-soft)]",
        destructive:
          "border-[var(--destructive)]/50 text-[var(--destructive)] bg-transparent",
        outline: "border-[var(--border)] text-[var(--muted)] bg-transparent",
        ghost: "border-transparent text-[var(--muted)] bg-transparent",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);
