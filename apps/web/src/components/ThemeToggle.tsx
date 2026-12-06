import { useEffect, useRef, useState } from "react";
import { getStoredTheme, waveToggle } from "../lib/theme.ts";
import { cn } from "../lib/cn.ts";

interface ThemeToggleProps {
  /** Additional classes — applied to the outer button. */
  className?: string;
  /** Size variant: "sm" (32 × 32) or "md" (36 × 36). Default "md". */
  size?: "sm" | "md";
}

export function ThemeToggle({ className = "", size = "md" }: ThemeToggleProps) {
  const [isDark, setIsDark] = useState(() => {
    if (typeof window === "undefined") return false;
    return getStoredTheme() === "dark";
  });
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const obs = new MutationObserver(() => {
      setIsDark(document.documentElement.getAttribute("data-theme") === "dark");
    });
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => obs.disconnect();
  }, []);

  const handleToggle = () => {
    // Derive the button's centre as the wave origin
    let origin: { x: number; y: number } | undefined;
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      origin = { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    }
    const next = waveToggle(origin);
    setIsDark(next === "dark");
  };

  const dim = size === "sm" ? "h-8 w-8" : "h-9 w-9";

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={handleToggle}
      className={cn(
        // base layout
        "relative flex items-center justify-center rounded-xl",
        "transition-all duration-150",
        dim,
        // colours — use CSS tokens so they react to both themes
        "text-text-muted",
        "hover:text-text-primary hover:bg-surface-100",
        "active:scale-90",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400",
        className,
      )}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={isDark}
    >
      {/* Sun icon — shown in dark mode (switch to light) */}
      <span
        className={cn(
          "absolute inset-0 flex items-center justify-center transition-all duration-200",
          isDark ? "opacity-100 rotate-0 scale-100" : "opacity-0 rotate-90 scale-50",
        )}
        aria-hidden="true"
      >
        <SunIcon />
      </span>

      {/* Moon icon — shown in light mode (switch to dark) */}
      <span
        className={cn(
          "absolute inset-0 flex items-center justify-center transition-all duration-200",
          isDark ? "opacity-0 -rotate-90 scale-50" : "opacity-100 rotate-0 scale-100",
        )}
        aria-hidden="true"
      >
        <MoonIcon />
      </span>
    </button>
  );
}

function SunIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="4" />
      <line x1="12" y1="2"  x2="12" y2="4" />
      <line x1="12" y1="20" x2="12" y2="22" />
      <line x1="4.22" y1="4.22"   x2="5.64" y2="5.64" />
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
      <line x1="2"  y1="12" x2="4"  y2="12" />
      <line x1="20" y1="12" x2="22" y2="12" />
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}
