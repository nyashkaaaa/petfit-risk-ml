import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLang } from "../i18n";

/** Section id on the result page → icon path. */
const TABS = [
  ["risk", "M4 17a8 8 0 1 1 16 0M12 17l4-5"],
  ["whatif", "M4 8h9M19 8h1M4 16h1M11 16h9M16 5.5v5M8 13.5v5"],
  ["plan", "M4 6.5l1.5 1.5L8 5M4 16.5l1.5 1.5L8 15M12 7h8M12 17h8"],
  ["schedule", "M5 6h14v14H5zM5 10h14M9 3.5V7M15 3.5V7"],
  ["portion", "M3 12h18a9 7 0 0 1-18 0zM9 8.5h.01M12 7h.01M15 8.5h.01"],
] as const;

/** Tab bar of the result page on phones: the page is long, each tab jumps to its section. */
export default function BottomNav() {
  const { t } = useLang();
  const [active, setActive] = useState<string>("risk");

  useEffect(() => {
    const update = () => {
      const line = window.innerHeight * 0.35;
      let now: string = TABS[0][0];
      for (const [id] of TABS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) now = id;
      }
      setActive(now);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  const jump = (id: string) => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  };

  // Portal: a fixed bar inside the animated page wrapper would move together with it.
  return createPortal(
    <nav aria-label={t.nav.label} className="lg:hidden fixed inset-x-0 bottom-0 z-20 bg-card border-t border-line pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto max-w-xl grid grid-cols-5">
        {TABS.map(([id, path]) => (
          <button
            key={id}
            type="button"
            onClick={() => jump(id)}
            aria-current={active === id ? "true" : undefined}
            className={`h-15 flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${active === id ? "text-risk" : "text-ink-3"}`}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d={path} />
            </svg>
            {t.nav[id]}
          </button>
        ))}
      </div>
    </nav>,
    document.body,
  );
}
