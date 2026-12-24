import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { api, type Answers, type Prediction } from "../api";
import { useLang } from "../i18n";
import Cat, { Bubble, type Mood } from "./Cat";
import RiskGauge, { LEVEL_TEXT } from "./RiskGauge";
import { Button, Card, EASE, Switch } from "./ui";

/** Habits the owner can change, and the healthier answer for each. Shown only when the current answer can improve. */
const CHANGES: { key: string; when: (a: Answers) => boolean; set: Partial<Answers> }[] = [
  { key: "begs", when: (a) => a.begs === "sometimes" || a.begs === "often", set: { begs: "rarely" } },
  { key: "gives_in", when: (a) => a.gives_in, set: { gives_in: false } },
  { key: "feeding", when: (a) => a.feeding === "free", set: { feeding: "2" } },
  { key: "treats", when: (a) => a.treats === "sometimes" || a.treats === "often", set: { treats: "rarely" } },
  { key: "human_food", when: (a) => a.human_food !== "never", set: { human_food: "never" } },
  { key: "play", when: (a) => a.play !== "daily", set: { play: "daily" } },
  { key: "outdoor", when: (a) => a.outdoor === "indoor", set: { outdoor: "yard" } },
  { key: "diet_type", when: (a) => a.diet_type === "dry", set: { diet_type: "mixed" } },
  { key: "chubby_ok", when: (a) => a.chubby_ok >= 3, set: { chubby_ok: 2 } },
];

/** Probability → how round the cat is drawn. */
export const chubOf = (p: number) => Math.min(1, Math.max(0, (p - 0.15) / 0.65));

export default function WhatIf({ answers, base }: { answers: Answers; base: Prediction }) {
  const { t } = useLang();
  const W = t.whatif;
  const options = useMemo(() => CHANGES.filter((c) => c.when(answers)), [answers]);
  const [effects, setEffects] = useState<Record<string, number>>({});
  const [on, setOn] = useState<string[]>([]);
  const [after, setAfter] = useState<Prediction>(base);
  const req = useRef(0);

  // effect of each change on its own, to sort the list and show the number next to it
  useEffect(() => {
    Promise.all(options.map((c) => api.predict({ ...answers, ...c.set }).then((p) => [c.key, p.probability - base.probability] as const)))
      .then((pairs) => setEffects(Object.fromEntries(pairs)))
      .catch(() => setEffects({}));
  }, [options, answers, base.probability]);

  // all switched-on changes together
  useEffect(() => {
    if (on.length === 0) {
      setAfter(base);
      return;
    }
    const merged = on.reduce<Answers>((a, k) => ({ ...a, ...options.find((c) => c.key === k)!.set }), answers);
    const id = ++req.current;
    const timer = window.setTimeout(() => {
      api.predict(merged).then((p) => id === req.current && setAfter(p)).catch(() => {});
    }, 120);
    return () => window.clearTimeout(timer);
  }, [on, options, answers, base]);

  const sorted = [...options].sort((a, b) => (effects[a.key] ?? 0) - (effects[b.key] ?? 0));
  const delta = Math.round((after.probability - base.probability) * 100);
  const mood: Mood = on.length === 0 ? "idle" : delta <= -2 ? "happy" : delta >= 2 ? "scared" : "idle";
  const say = on.length === 0 ? W.catSays.same : delta <= -2 ? W.catSays.better : delta >= 2 ? W.catSays.worse : W.catSays.same;

  if (options.length === 0) {
    return (
      <section className="mt-20" id="whatif">
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">{W.title}</h2>
        <p className="mt-3 text-ink-2 max-w-2xl">{W.none}</p>
      </section>
    );
  }

  return (
    <section className="mt-20" id="whatif">
      <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">{W.title}</h2>
      <p className="mt-2 text-ink-2 max-w-2xl text-pretty">{W.lead}</p>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-5">
        <Card className="p-6 sm:p-8 flex flex-col items-center">
          <Bubble text={say} className="self-stretch" />
          <Cat chub={chubOf(after.probability)} mood={mood} bump={on.length} size={210} className="mt-2" label="PetFit cat" />
          <div className="mt-2 w-full">
            <RiskGauge probability={after.probability} baseline={base.baseline} level={after.level} compact delay={0} />
          </div>
          <div className="mt-5 flex items-center gap-3 text-sm tabular">
            <span className="text-ink-3">{W.now} {Math.round(base.probability * 100)}%</span>
            <span className="text-ink-3">→</span>
            <span className="font-semibold">{W.after} {Math.round(after.probability * 100)}%</span>
            <AnimatePresence mode="popLayout">
              {on.length > 0 && delta !== 0 && (
                <motion.span
                  key={delta}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25, ease: EASE }}
                  className={`px-2 py-0.5 rounded-full text-xs font-medium ${delta < 0 ? "bg-safe-soft text-safe-ink" : "bg-risk-soft text-risk-ink"}`}
                >
                  {W.points(delta)}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          {after.level !== base.level && (
            <p className={`mt-2 text-sm font-medium ${LEVEL_TEXT[after.level]}`}>
              {W.levelChange(t.result.level[base.level], t.result.level[after.level])}
            </p>
          )}
        </Card>

        <div className="space-y-2.5">
          {sorted.map((c) => {
            const e = effects[c.key];
            const pts = e === undefined ? null : Math.round(e * 100);
            return (
              <Switch key={c.key} checked={on.includes(c.key)}
                onChange={(v) => setOn((s) => (v ? [...s, c.key] : s.filter((k) => k !== c.key)))}>
                <span className="flex items-center justify-between gap-3">
                  <span className="text-[15px] leading-snug text-pretty">{W.changes[c.key]}</span>
                  {pts !== null && (
                    <span
                      title={pts >= 0 ? W.noEffectHint : undefined}
                      className={`shrink-0 text-xs font-medium tabular px-2 py-0.5 rounded-full ${
                        pts < 0 ? "bg-safe-soft text-safe-ink" : "bg-sand text-ink-3"
                      }`}
                    >
                      {pts < 0 ? W.points(pts) : W.noEffect}
                    </span>
                  )}
                </span>
              </Switch>
            );
          })}
          {on.length > 0 && (
            <Button variant="ghost" className="h-10 px-4 text-sm" onClick={() => setOn([])}>
              {W.reset}
            </Button>
          )}
          <p className="pt-2 text-xs text-ink-3 text-pretty">≈ 0: {W.noEffectHint}.</p>
        </div>
      </div>
    </section>
  );
}
