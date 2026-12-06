const STORAGE_KEY = "youthbiz_theme";
export type Theme = "light" | "dark";

// ── Preference helpers ────────────────────────────────────────────────────────

export function getStoredTheme(): Theme {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "dark" || stored === "light") return stored;
  } catch { /* ignore */ }
  if (typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

export function getActiveTheme(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.getAttribute("data-theme") === "dark"
    ? "dark"
    : "light";
}

export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
  try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* ignore */ }
}

// ── Circular wave reveal ──────────────────────────────────────────────────────
//
// Implementation: CSS clip-path circle() reveal on a full-screen overlay div.
//
// Steps:
//   1. Create #yt-wave overlay painted with the DESTINATION theme background.
//   2. Animate clip-path from a point (at the toggle button) to full coverage.
//   3. Once coverage is complete, flip the data-theme attribute and remove
//      the overlay — the page now matches the destination theme underneath.
//
// This avoids the View Transition API (requires Chrome 111+ and a flag in
// some browsers) and avoids full-page remounts.  The clip-path approach is
// well-supported (all modern browsers) and runs entirely on the compositor.
//
// Reduced-motion: the overlay is hidden by CSS (@media prefers-reduced-motion)
// so the theme switches instantly without any visual animation.

type OriginPoint = { x: number; y: number };

function computeRadius(origin: OriginPoint): number {
  const { innerWidth: w, innerHeight: h } = window;
  // Max distance from origin to any corner of the viewport
  const corners = [
    { x: 0, y: 0 }, { x: w, y: 0 },
    { x: 0, y: h }, { x: w, y: h },
  ];
  return Math.max(
    ...corners.map(c => Math.hypot(c.x - origin.x, c.y - origin.y)),
  );
}

let activeTransition: (() => void) | null = null;

export function waveToggle(origin?: OriginPoint): Theme {
  const current = getActiveTheme();
  const next: Theme = current === "dark" ? "light" : "dark";

  // Cancel any in-flight transition
  if (activeTransition) { activeTransition(); activeTransition = null; }

  // Decide the reveal origin
  const o: OriginPoint = origin ?? {
    x: window.innerWidth - 32,
    y: 32,
  };

  // Destination theme surface colour for the overlay
  const destBg = next === "dark" ? "#1a1824" : "#f3f0f8";
  const radius  = computeRadius(o);

  // Build the overlay
  const wave = document.createElement("div");
  wave.id = "yt-wave";
  wave.style.cssText = `
    position: fixed; inset: 0; z-index: 9999;
    pointer-events: none;
    background: ${destBg};
    clip-path: circle(0px at ${o.x}px ${o.y}px);
    will-change: clip-path;
  `;
  document.body.appendChild(wave);

  // Respect reduced-motion — CSS hides the overlay, so we just apply instantly
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (prefersReduced) {
    applyTheme(next);
    wave.remove();
    activeTransition = null;
    return next;
  }

  // Run the animation via requestAnimationFrame to ensure the initial
  // clip-path: circle(0px) has been painted before we expand it.
  let raf1 = 0, raf2 = 0;
  let done = false;

  const cleanup = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf1);
    cancelAnimationFrame(raf2);
    wave.remove();
    activeTransition = null;
  };

  activeTransition = () => {
    // If cancelled mid-flight, still commit the theme change
    applyTheme(next);
    cleanup();
  };

  // Duration driven by CSS variable (fall back to 520ms)
  const durationMs = (() => {
    const raw = getComputedStyle(document.documentElement)
      .getPropertyValue("--duration-reveal")
      .trim();
    return raw ? parseFloat(raw) : 520;
  })();

  raf1 = requestAnimationFrame(() => {
    raf2 = requestAnimationFrame(() => {
      wave.style.transition = `clip-path ${durationMs}ms cubic-bezier(0.16, 1, 0.3, 1)`;
      wave.style.clipPath = `circle(${radius}px at ${o.x}px ${o.y}px)`;

      const onEnd = () => {
        // Theme is now fully covered — swap the attribute and remove overlay
        applyTheme(next);
        cleanup();
        wave.removeEventListener("transitionend", onEnd);
      };
      wave.addEventListener("transitionend", onEnd);

      // Safety timeout in case transitionend misfires
      setTimeout(() => { applyTheme(next); cleanup(); }, durationMs + 200);
    });
  });

  return next;
}

/** Convenience: instant apply without animation (used by main.tsx on boot). */
export function toggleTheme(): Theme {
  const next: Theme = getActiveTheme() === "dark" ? "light" : "dark";
  applyTheme(next);
  return next;
}
