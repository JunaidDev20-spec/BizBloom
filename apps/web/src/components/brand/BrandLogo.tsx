/**
 * BrandLogo — single reusable BizBloom branding component.
 *
 * Usage:
 *   <BrandLogo />                        full logo, auto theme
 *   <BrandLogo variant="mark" />         leaf symbol only
 *   <BrandLogo variant="full" surface="dark" />   force dark treatment
 *   <BrandLogo size="lg" />              larger sizing
 *
 * variant:
 *   "full"  — leaf mark + "BizBloom" wordmark (default)
 *   "mark"  — leaf mark only (compact, e.g. collapsed sidebar)
 *
 * surface:
 *   "auto"  — reads data-theme from <html> at runtime (default)
 *   "dark"  — always use white wordmark (login panel, dark sidebar)
 *   "light" — always use deep-forest wordmark (light backgrounds)
 *
 * size:
 *   "xs"  — 20px mark   (collapsed sidebar icon)
 *   "sm"  — 26px mark   (mobile drawer, topbar)
 *   "md"  — 32px mark   (sidebar header default)   ← default
 *   "lg"  — 40px mark   (login page branding panel)
 *   "xl"  — 52px mark   (large display)
 *
 * The leaf symbol asset (`/assets/brand/leaf-mark.png`) is a 1774×887
 * PNG on a white background.  On DARK surfaces we apply
 * mix-blend-mode: screen so the white background becomes invisible
 * against the dark panel and only the coloured leaf pixels remain vivid.
 * On LIGHT surfaces we apply mix-blend-mode: multiply which drops the
 * white background against light surfaces while preserving leaf colours.
 *
 * The wordmark is rendered as live text, inheriting the design system's
 * Inter typeface, so colour and weight adapt to any theme token change
 * without regenerating image assets.
 */

import { useEffect, useState } from "react";
import { cn } from "../../lib/cn.ts";

// ── Types ─────────────────────────────────────────────────────────────────────

export type LogoVariant = "full" | "mark";
export type LogoSurface = "auto" | "dark" | "light";
export type LogoSize    = "xs" | "sm" | "md" | "lg" | "xl";

interface BrandLogoProps {
  variant?: LogoVariant;
  surface?: LogoSurface;
  size?:    LogoSize;
  className?: string;
  /** Override the img alt text. Defaults to "BizBloom" for full, "BizBloom logo mark" for mark. */
  alt?: string;
}

// ── Size scale ────────────────────────────────────────────────────────────────
// mark image display size in px (height; width auto because asset is 2:1)

const MARK_HEIGHT: Record<LogoSize, number> = {
  xs: 20,
  sm: 26,
  md: 32,
  lg: 40,
  xl: 52,
};

// Wordmark font sizes paired to each mark height (px)
const WORDMARK_SIZE: Record<LogoSize, string> = {
  xs: "13px",
  sm: "15px",
  md: "17px",
  lg: "22px",
  xl: "28px",
};

// Gap between mark and wordmark
const WORDMARK_GAP: Record<LogoSize, string> = {
  xs: "6px",
  sm: "7px",
  md: "9px",
  lg: "12px",
  xl: "14px",
};

// ── Component ─────────────────────────────────────────────────────────────────

export function BrandLogo({
  variant  = "full",
  surface  = "auto",
  size     = "md",
  className = "",
  alt,
}: BrandLogoProps) {
  // Resolve the actual surface when "auto"
  const [resolvedSurface, setResolvedSurface] = useState<"dark" | "light">(() => {
    if (surface !== "auto") return surface;
    if (typeof document === "undefined") return "light";
    return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  });

  useEffect(() => {
    if (surface !== "auto") {
      setResolvedSurface(surface);
      return;
    }
    // Stay in sync with the app-wide theme toggle
    const sync = () => {
      setResolvedSurface(
        document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
      );
    };
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, [surface]);

  const markH   = MARK_HEIGHT[size];
  // The leaf-mark asset is 1774×887 — aspect ratio ≈ 2:1 — so width ≈ 2× height.
  // We display it at natural ratio by setting height and width: auto.
  const markAlt = alt ?? (variant === "full" ? "BizBloom" : "BizBloom logo mark");

  // Wordmark colour adapts to resolved surface
  const wordmarkColor = resolvedSurface === "dark" ? "#FFFFFF" : "#0B2E24";

  // The leaf PNG has a white background.
  // • On dark surfaces: mix-blend-mode: screen — white merges with the dark bg,
  //   coloured leaf pixels remain fully visible.
  // • On light surfaces: mix-blend-mode: multiply — white multiplied by any
  //   light bg = light bg (effectively transparent), colours preserved.
  const blendMode = resolvedSurface === "dark" ? "screen" : "multiply";

  return (
    <span
      className={cn("inline-flex shrink-0 items-center", className)}
      style={{ gap: variant === "full" ? WORDMARK_GAP[size] : undefined }}
    >
      {/* ── Leaf mark ────────────────────────────────────────────────────── */}
      <img
        src="/assets/brand/leaf-mark.png"
        alt={markAlt}
        height={markH}
        width={markH * 2}            // 2:1 intrinsic ratio
        style={{
          height:        markH,
          width:         "auto",
          display:       "block",
          objectFit:     "contain",
          mixBlendMode:  blendMode,
          flexShrink:    0,
          userSelect:    "none",
          pointerEvents: "none",
        }}
        draggable={false}
      />

      {/* ── Wordmark ─────────────────────────────────────────────────────── */}
      {variant === "full" && (
        <span
          aria-hidden="true"          // img alt already names the logo
          style={{
            fontFamily:     "Inter, system-ui, sans-serif",
            fontSize:       WORDMARK_SIZE[size],
            fontWeight:     700,
            letterSpacing:  "-0.025em",
            lineHeight:     1,
            color:          wordmarkColor,
            whiteSpace:     "nowrap",
            userSelect:     "none",
            transition:     "color 220ms ease",
          }}
        >
          BizBloom
        </span>
      )}
    </span>
  );
}
