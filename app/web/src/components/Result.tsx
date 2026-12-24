import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { api, type Answers, type Prediction } from "../api";
import { useLang } from "../i18n";
import BottomNav from "./BottomNav";
import Cat from "./Cat";
import FactorBars from "./FactorBars";
import Loading from "./Loading";
import Plan from "./Plan";
import PortionPlanner from "./PortionPlanner";
import RiskGauge, { LEVEL_TEXT } from "./RiskGauge";
import Schedule from "./Schedule";
import { Button, Card, EASE } from "./ui";
import WhatIf, { chubOf } from "./WhatIf";

const MIN_LOADING_MS = 1800; // long enough to see the cat on the scales

const BADGE = {
  low: "bg-safe-soft text-safe-ink",
  medium: "bg-mid-soft text-mid",
  high: "bg-risk-soft text-risk-ink",
};

export default function Result({ answers }: { answers: Answers }) {
  const { t } = useLang();
  const R = t.result;
  const [pred, setPred] = useState<Prediction | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError(null);
    const wait = new Promise((r) => window.setTimeout(r, MIN_LOADING_MS));
    Promise.all([api.predict(answers), wait])
      .then(([p]) => setPred(p))
      .catch((e: Error) => setError(e.message));
  }, [answers, attempt]);

  if (error) {
    const offline = !navigator.onLine;
    return (
      <div className="mx-auto max-w-xl px-5 py-24 text-center">
        <Cat mood="scared" chub={0.3} size={160} className="mx-auto" label="PetFit cat" />
        <h2 className="mt-6 text-2xl font-semibold">{offline ? t.offline.title : R.error}</h2>
        <p className="mt-3 text-ink-2">
          {offline ? t.offline.text : (
            <>{R.errorHint} <code className="px-1.5 py-0.5 rounded bg-sand text-ink">uvicorn app.api:app</code> {R.errorHint2}</>
          )}
        </p>
        <Button onClick={() => setAttempt((n) => n + 1)} className="mt-6">{t.retry}</Button>
        {!offline && <p className="mt-4 text-xs text-ink-3">{error}</p>}
      </div>
    );
  }

  if (!pred) return <Loading />;

  const ratio = pred.probability / pred.baseline;
  const level = pred.level;

  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8 pt-6 pb-10">
      <section id="risk" className="grid md:grid-cols-[minmax(0,1fr)_auto] gap-6 items-end">
        <div>
          {answers.cat_name && <p className="mb-3 text-sm font-medium text-ink-2">{R.forCat(answers.cat_name)}</p>}
          <motion.span
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: EASE }}
            className={`inline-flex items-center gap-2 px-3 h-8 rounded-full text-sm font-semibold ${BADGE[level]}`}
          >
            <span className="size-2 rounded-full bg-current" />
            {R.level[level]}
          </motion.span>
          <h1 className="mt-4 text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-balance max-w-3xl">{R.title(answers.sex)[level]}</h1>
          <p className="mt-4 text-ink-2 text-lg max-w-2xl text-pretty">
            {ratio >= 1.15 ? R.ratioUp(ratio.toLocaleString(t.locale, { maximumFractionDigits: 1 })) : ratio <= 0.85 ? R.ratioDown : R.ratioSame}{" "}
            {R.levelNote(answers.sex)[level]}
          </p>
        </div>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE, delay: 0.2 }}
          className="hidden md:block">
          <Cat chub={chubOf(pred.probability)} mood={level === "low" ? "happy" : level === "medium" ? "idle" : "scared"} size={170} label="PetFit cat" />
        </motion.div>
      </section>

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-5">
        <Card className="p-7 sm:p-8 flex flex-col justify-center">
          <RiskGauge probability={pred.probability} baseline={pred.baseline} level={level} />
          <p className="mt-6 text-sm text-ink-2 text-center text-pretty">{R.gaugeNote}</p>
          <p className="mt-3 text-xs text-ink-3 text-center flex items-center justify-center gap-2">
            <span className="inline-block w-3 h-0.5 bg-ink rotate-[-50deg]" aria-hidden />
            {R.baselineMark(Math.round(pred.baseline * 100))}
          </p>
          <div className="mt-4 flex justify-center gap-1.5 text-[11px] font-medium" aria-label={R.levelScale}>
            {(["low", "medium", "high"] as const).map((l) => (
              <span key={l} className={`px-2 py-0.5 rounded-full ${l === level ? BADGE[l] : "bg-sand text-ink-3"}`}>{R.level[l]}</span>
            ))}
          </div>
        </Card>
        <Card className="p-7 sm:p-8">
          <h2 className="text-lg font-semibold">{R.factorsTitle}</h2>
          <p className="mt-1 text-sm text-ink-2 mb-6">{R.factorsNote}</p>
          <FactorBars factors={pred.factors} answers={answers} />
        </Card>
      </div>

      <WhatIf answers={answers} base={pred} />
      <Plan factors={pred.factors} name={answers.cat_name} />
      <Schedule level={level} answers={answers} />
      <PortionPlanner answers={answers} atRisk={pred.at_risk} />

      <p className={`mt-16 text-xs text-ink-3`}>
        {R.model(pred.model_version, Math.round(pred.threshold * 100))} <span className={LEVEL_TEXT[level]}>·</span> {R.levelScale}
      </p>
      <BottomNav />
    </div>
  );
}
