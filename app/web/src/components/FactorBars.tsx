import { motion } from "motion/react";
import type { Factor } from "../api";
import { EASE } from "./ui";

/** Diverging bars: right (orange) pushes toward "at risk", left (blue) protects. Like a SHAP waterfall, without the sums. */
export default function FactorBars({ factors, limit = 7 }: { factors: Factor[]; limit?: number }) {
  const shown = factors.filter((f) => Math.abs(f.impact) > 0.01).slice(0, limit);
  const max = Math.max(...shown.map((f) => Math.abs(f.impact)), 0.1);

  return (
    <div>
      <div className="flex justify-between text-xs text-ink-3 mb-3 pl-[42%]">
        <span>← снижает</span>
        <span>повышает →</span>
      </div>
      <ul className="space-y-1">
        {shown.map((f, i) => {
          const w = (Math.abs(f.impact) / max) * 50;
          const up = f.impact > 0;
          return (
            <li key={f.feature} className="grid grid-cols-[42%_1fr] items-center gap-3 py-1.5">
              <div className="min-w-0">
                <p className="text-sm font-medium leading-snug text-pretty">{f.label}</p>
                <p className="text-xs text-ink-3 truncate">{f.value}</p>
              </div>
              <div className="relative h-7">
                <div className="absolute left-1/2 top-0 bottom-0 w-px bg-line" />
                <motion.div
                  // width is static; the grow is a scaleX from the centre line (composite-only, no layout per frame)
                  className={`absolute top-1.5 h-4 ${up ? "bg-risk rounded-r-md origin-left" : "bg-safe rounded-l-md origin-right"}`}
                  style={{ width: `${w}%`, ...(up ? { left: "50%" } : { right: "50%" }) }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.7, ease: EASE, delay: 0.5 + i * 0.07 }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
