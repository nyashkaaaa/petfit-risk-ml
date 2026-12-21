import { motion } from "motion/react";
import type { Answers, Factor } from "../api";
import { fmt, useLang } from "../i18n";
import { EASE } from "./ui";

/** The owner's own answer behind a factor, in the current language. */
export function factorValue(feature: string, a: Answers, t: ReturnType<typeof useLang>["t"], lang: ReturnType<typeof useLang>["lang"]) {
  const s = t.survey.a;
  switch (feature) {
    case "beg.food":
      return t.freq[a.begs];
    case "give.in.beg":
      return a.gives_in ? t.yes : t.no;
    case "age_group":
      return `${fmt(a.age_years, lang)} ${t.common.years}`;
    case "rt.chubby":
      return t.chubbyValue(a.chubby_ok);
    case "neuter.status":
      return a.neutered ? t.yes : t.no;
    case "feeding.frq":
      return { "1": s.f1, "2": s.f2, "3+": s.f3, free: s.free }[a.feeding];
    case "diet_type":
      return { dry: s.dry, wet: s.wet, mixed: s.mixedDiet, other: s.other }[a.diet_type];
    case "frq.snack":
      return t.freq[a.treats];
    case "frq.humanfood":
      return t.freq[a.human_food];
    case "frq.play":
      return { daily: s.daily, weekly: s.weekly, rarely: s.rarely }[a.play];
    case "indoor":
      return { indoor: s.indoor, yard: s.yard, street: s.street }[a.outdoor];
    case "sex":
      return a.sex === "male" ? s.male : s.female;
    case "breed_group":
      return a.breed === "mixed" ? s.mixed : s.purebred;
    default:
      return "";
  }
}

/** Diverging bars: right (red) pushes toward "at risk", left (green) protects. Like a SHAP waterfall, without the sums. */
export default function FactorBars({ factors, answers, limit = 7 }: { factors: Factor[]; answers: Answers; limit?: number }) {
  const { t, lang } = useLang();
  const shown = factors.filter((f) => Math.abs(f.impact) > 0.002).slice(0, limit);
  const max = Math.max(...shown.map((f) => Math.abs(f.impact)), 0.01);

  return (
    <div>
      <div className="flex justify-between text-xs text-ink-3 mb-3 pl-[42%]">
        <span>{t.result.lower}</span>
        <span>{t.result.higher}</span>
      </div>
      <ul className="space-y-1">
        {shown.map((f, i) => {
          const w = (Math.abs(f.impact) / max) * 50;
          const up = f.impact > 0;
          return (
            <li key={f.feature} className="grid grid-cols-[42%_1fr] items-center gap-3 py-1.5">
              <div className="min-w-0">
                <p className="text-sm font-medium leading-snug text-pretty">{t.factor[f.feature] ?? f.label}</p>
                <p className="text-xs text-ink-3 truncate">{factorValue(f.feature, answers, t, lang) || f.value}</p>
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
