import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center border border-transparent text-[13px] font-medium uppercase tracking-[0.12em] whitespace-nowrap transition-colors outline-none select-none focus-visible:outline-none focus-visible:border-[var(--primary)] disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--primary)] text-[var(--primary-contrast)] hover:bg-[var(--primary-hover)]",
        outline:
          "border-[var(--border)] bg-transparent text-[var(--fg)] hover:border-[var(--primary)] hover:text-[var(--primary)]",
        secondary:
          "border-[var(--secondary)]/40 bg-transparent text-[var(--secondary)] hover:border-[var(--secondary)] hover:bg-[var(--secondary-soft)]",
        ghost:
          "bg-transparent text-[var(--fg-dim)] hover:text-[var(--secondary)]",
        destructive:
          "border-[var(--destructive)]/40 bg-transparent text-[var(--destructive)] hover:bg-[var(--destructive)]/10",
        link: "text-[var(--primary)] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 gap-2 px-5",
        sm: "h-9 gap-1.5 px-3 text-[11px]",
        lg: "h-12 gap-2.5 px-7 text-sm",
        icon: "size-11",
        "icon-sm": "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
