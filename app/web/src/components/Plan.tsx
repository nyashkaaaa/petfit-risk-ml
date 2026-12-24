import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Factor } from "../api";
import { useLang } from "../i18n";
import Cat, { Bubble } from "./Cat";
import { Button, Card, EASE, Icon } from "./ui";

/** Small authored icons for the advice cards. */
const PICTO: Record<string, string> = {
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  scale: "M5 20h14l-2-12H7zM9 8a3 3 0 0 1 6 0M12 11v3",
  bowl: "M3 12h18a9 9 0 0 1-18 0zM8 9c0-2 2-2 2-4M13 9c0-2 2-2 2-4",
  ball: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM4 9c5 1 9 5 10 11M9 3.5c1 5 5 9 11 9.5",
  home: "M4 11l8-7 8 7v9H4zM10 20v-5h4v5",
};
const ICON_OF: Record<string, keyof typeof PICTO> = {
  "beg.food": "clock",
  "give.in.beg": "heart",
  "rt.chubby": "scale",
  "feeding.frq": "bowl",
  diet_type: "scale",
  "frq.snack": "bowl",
  "frq.humanfood": "bowl",
  "frq.play": "ball",
  indoor: "home",
  "neuter.status": "bowl",
  age_group: "scale",
  keep: "heart",
};

const KEY = "petfit-plan";
type Saved = { habits: string[]; done: Record<string, boolean[]> };

function load(): Saved {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Saved;
  } catch {
    /* storage blocked or broken: start empty */
  }
  return { habits: [], done: {} };
}

export default function Plan({ factors, name = "" }: { factors: Factor[]; name?: string }) {
  const { t } = useLang();
  const P = t.plan;

  // advice for the answers that push the score up the most; "keep" when nothing does
  const tips = useMemo(() => {
    const keys = factors.filter((f) => f.impact > 0.003 && P.tips[f.feature]).map((f) => f.feature).slice(0, 4);
    return keys.length ? keys : ["keep"];
  }, [factors, P]);

  const [saved, setSaved] = useState<Saved>(load);
  useEffect(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {
      /* ignore */
    }
  }, [saved]);

  const habits = saved.habits.filter((h) => P.tips[h]);
  const toggleHabit = (k: string) =>
    setSaved((s) =>
      s.habits.includes(k)
        ? { ...s, habits: s.habits.filter((h) => h !== k) }
        : { habits: [...s.habits, k], done: { ...s.done, [k]: s.done[k] ?? Array(7).fill(false) } },
    );
  const tick = (k: string, d: number) =>
    setSaved((s) => {
      const row = [...(s.done[k] ?? Array(7).fill(false))];
      row[d] = !row[d];
      return { ...s, done: { ...s.done, [k]: row } };
    });

  const total = habits.length * 7;
  const doneCount = habits.reduce((n, h) => n + (saved.done[h] ?? []).filter(Boolean).length, 0);
  const finished = total > 0 && doneCount === total;

  return (
    <section className="mt-20" id="plan">
      <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">{P.title}</h2>
      <p className="mt-2 text-ink-2 max-w-2xl text-pretty">{P.lead}</p>

      <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {tips.map((k, i) => {
          const tip = P.tips[k];
          const active = habits.includes(k);
          return (
            <motion.div key={k} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
              transition={{ duration: 0.4, ease: EASE, delay: i * 0.06 }}>
              <Card className={`h-full p-5 flex flex-col transition-colors ${active ? "border-safe" : ""}`}>
                <span className={`grid place-items-center size-11 rounded-2xl ${active ? "bg-safe text-paper" : "bg-sand text-ink"}`}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d={PICTO[ICON_OF[k] ?? "heart"]} />
                  </svg>
                </span>
                <h3 className="mt-4 font-semibold tracking-tight">{tip.title}</h3>
                <p className="mt-1.5 text-sm text-ink-2 leading-relaxed text-pretty flex-1">{tip.text}</p>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleHabit(k)}
                  className={`mt-4 h-10 rounded-full text-sm font-medium inline-flex items-center justify-center gap-1.5 border transition-colors active:scale-[0.97] ${
                    active ? "bg-safe text-paper border-safe" : "border-line hover:border-ink-3"
                  }`}
                >
                  <Icon name={active ? "check" : "plus"} size={16} />
                  {active ? P.added : P.add}
                </button>
              </Card>
            </motion.div>
          );
        })}
      </div>

      <Card className="mt-5 p-5 sm:p-7">
        {habits.length === 0 ? (
          <p className="text-ink-3 text-center py-6 text-pretty">{P.empty}</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_200px] gap-6 items-center">
            <div className="min-w-0 overflow-x-auto -mx-1 px-1">
              <table className="w-full min-w-[520px] border-separate border-spacing-y-2">
                <thead>
                  <tr className="text-xs text-ink-3">
                    <th className="text-left font-normal" />
                    {Array.from({ length: 7 }, (_, d) => (
                      <th key={d} className="font-normal w-12">{P.day(d + 1)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {habits.map((h) => (
                    <tr key={h}>
                      <td className="pr-3 text-sm font-medium">{P.tips[h].title}</td>
                      {Array.from({ length: 7 }, (_, d) => {
                        const v = saved.done[h]?.[d] ?? false;
                        return (
                          <td key={d} className="text-center">
                            <button
                              type="button"
                              aria-pressed={v}
                              aria-label={`${P.tips[h].title}, ${P.day(d + 1)}`}
                              onClick={() => tick(h, d)}
                              className={`size-9 rounded-full border grid place-items-center mx-auto transition-colors active:scale-90 ${
                                v ? "bg-safe border-safe text-paper" : "border-line hover:border-ink-3 bg-paper"
                              }`}
                            >
                              <AnimatePresence>
                                {v && (
                                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
                                    transition={{ type: "spring", bounce: 0.5, duration: 0.35 }}>
                                    <Icon name="check" size={16} />
                                  </motion.span>
                                )}
                              </AnimatePresence>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-4 flex items-center gap-4">
                <div className="flex-1 h-2 rounded-full bg-sand overflow-hidden">
                  <motion.div className="h-full bg-safe rounded-full origin-left" animate={{ scaleX: total ? doneCount / total : 0 }}
                    initial={false} transition={{ duration: 0.5, ease: EASE }} />
                </div>
                <span className="text-sm text-ink-2 tabular shrink-0">{P.progress(doneCount, total)}</span>
              </div>
              <Button variant="ghost" className="mt-2 h-9 px-3 text-sm" onClick={() => setSaved({ habits, done: {} })}>
                {P.clear}
              </Button>
            </div>
            <div className="hidden lg:flex flex-col items-center">
              <Bubble text={finished ? P.done(name) : P.progress(doneCount, total)} />
              <Cat chub={0.45 - (total ? doneCount / total : 0) * 0.3} mood={finished ? "happy" : doneCount > 0 ? "play" : "idle"} size={150} className="mt-2" label="PetFit cat" />
            </div>
          </div>
        )}
      </Card>
    </section>
  );
}
