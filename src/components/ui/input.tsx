import * as React from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 border-0 border-b border-[var(--border)] bg-transparent px-0 py-1 text-base text-[var(--fg)] transition-colors outline-none placeholder:text-[var(--muted-dim)] caret-[var(--primary)] focus-visible:outline-none focus-visible:border-b-[var(--primary)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-[var(--destructive)]",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
