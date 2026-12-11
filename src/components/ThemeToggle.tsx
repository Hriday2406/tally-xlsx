import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/use-theme";

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const isDark = theme === "dark";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
      className="group inline-flex h-9 w-9 items-center justify-center border border-[var(--border)] bg-transparent text-[var(--fg-dim)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)] focus-visible:outline-none focus-visible:border-[var(--primary)]"
    >
      {isDark ? (
        <Sun className="h-4 w-4" strokeWidth={1.25} />
      ) : (
        <Moon className="h-4 w-4" strokeWidth={1.25} />
      )}
    </button>
  );
}
