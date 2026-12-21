import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { api, type FeederState, type Food, type Portion } from "../api";
import { Button, CountUp, EASE, Icon } from "./ui";
import { fmt, useLang } from "../i18n";

type Phase = "idle" | "sending" | "dispensing" | "done" | "error";

const KIBBLES = Array.from({ length: 18 }, (_, i) => ({
  // deterministic spread so the pile looks the same every time
  landX: 62 + ((i * 37) % 36),
  landY: 176 - (i % 4) * 2.5,
  delay: i * 0.08,
}));

function FeederSvg({ phase, run, fill }: { phase: Phase; run: number; fill: number }) {
  const reduce = useReducedMotion();
  const { t } = useLang();
  const dispensing = phase === "dispensing";
  return (
    <svg viewBox="0 0 160 200" className="w-full max-w-[200px]" role="img" aria-label={t.feeder.aria}>
      <defs>
        <clipPath id="hopper">
          <path d="M30 14 H130 L112 92 H48 Z" />
        </clipPath>
        <clipPath id="bowl">
          <path d="M36 162 H124 L114 188 H46 Z" />
        </clipPath>
      </defs>
      {/* hopper */}
      <path d="M30 14 H130 L112 92 H48 Z" fill="var(--color-card)" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" />
      <motion.rect
        clipPath="url(#hopper)"
        x="20" width="120" y="0" height="100"
        fill="var(--color-sand)"
        initial={false}
        animate={{ y: 30 + (1 - fill) * 50 }}
        transition={{ duration: 1.6, ease: EASE }}
      />
      <path d="M30 14 H130 L112 92 H48 Z" fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" />
      {/* body + chute */}
      <rect x="44" y="92" width="72" height="18" rx="4" fill="var(--color-ink)" />
      <motion.circle cx="104" cy="101" r="3" initial={false}
        animate={{ fill: dispensing ? "var(--color-risk)" : phase === "done" ? "var(--color-safe)" : "var(--color-ink-3)" }} />
      <rect x="72" y="110" width="16" height="12" fill="var(--color-ink)" />
      {/* kibbles */}
      {dispensing && !reduce &&
        KIBBLES.map((k, i) => (
          <motion.circle
            key={`${run}-${i}`}
            r="3.2"
            fill="var(--color-risk)"
            initial={{ cx: 80, cy: 120, opacity: 0 }}
            animate={{ cx: k.landX, cy: k.landY, opacity: [0, 1, 1, 0] }}
            transition={{ duration: 0.55, delay: k.delay, ease: "easeIn", opacity: { times: [0, 0.1, 0.85, 1], duration: 0.55, delay: k.delay } }}
          />
        ))}
      {/* bowl */}
      <motion.rect
        clipPath="url(#bowl)"
        x="30" width="100" y="162" height="28"
        fill="var(--color-risk)"
        style={{ transformBox: "fill-box", transformOrigin: "bottom" }}
        initial={false}
        animate={{ scaleY: phase === "dispensing" || phase === "done" ? 0.55 : 0 }}
        transition={{ duration: reduce ? 0 : 1.6, ease: EASE, delay: reduce ? 0 : 0.3 }}
        opacity={0.85}
      />
      <path d="M36 162 H124 L114 188 H46 Z" fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" />
      <line x1="26" y1="192" x2="134" y2="192" stroke="var(--color-line)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function Feeder({ food, portion }: { food: Food; portion: Portion }) {
  const { t, lang } = useLang();
  const F = t.feeder;
  const [phase, setPhase] = useState<Phase>("idle");
  const [sentAt, setSentAt] = useState("");
  const [state, setState] = useState<FeederState | null>(null);
  const [run, setRun] = useState(0);
  const timer = useRef<number | undefined>(undefined);

  // a new food or portion means the schedule on the device is out of date
  useEffect(() => {
    setPhase("idle");
  }, [portion]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const send = async () => {
    setPhase("sending");
    try {
      const res = await api.feeder(food.food_id, portion.meals);
      setState(res);
      setSentAt(new Date().toLocaleTimeString(t.locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      setRun((r) => r + 1);
      setPhase("dispensing");
      timer.current = window.setTimeout(() => setPhase("done"), 2200);
    } catch {
      setPhase("error");
    }
  };

  const first = portion.meals[0];

  return (
    <div className="mt-8 pt-8 border-t border-line grid sm:grid-cols-[200px_1fr] gap-8 items-center">
      <div className="flex justify-center">
        <FeederSvg phase={phase} run={run} fill={phase === "done" ? 0.78 : 0.85} />
      </div>
      <div>
        <p className="text-sm font-medium">{F.schedule}</p>
        <ol className="mt-3 space-y-2">
          {portion.meals.map((m, i) => (
            <li key={m.time} className="flex items-center gap-3 text-sm tabular">
              <span className="w-12 text-ink-2">{m.time}</span>
              <span className="flex-1 h-px bg-line" />
              <span className={i === 0 && phase !== "idle" ? "font-medium" : ""}>
                {fmt(m.grams, lang)} {t.common.g}
              </span>
            </li>
          ))}
        </ol>

        <div className="mt-6 flex flex-wrap items-center gap-4 min-h-12">
          <Button onClick={send} disabled={phase === "sending" || phase === "dispensing"}>
            {phase === "done" ? F.again : F.send}
          </Button>
          <AnimatePresence mode="wait">
            {phase === "dispensing" && (
              <motion.span key="d" className="text-sm text-ink-2 tabular" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                {F.dispensing(first.time)}<CountUp value={first.grams} decimals={1} duration={1.8} /> {t.common.g}
              </motion.span>
            )}
            {phase === "done" && (
              <motion.span key="ok" className="text-sm text-safe-ink font-medium flex items-center gap-1.5" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
                <Icon name="check" size={16} /> {F.saved}
              </motion.span>
            )}
            {phase === "error" && (
              <motion.span key="e" className="text-sm text-risk-ink" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                {F.error}
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        {state && phase === "done" && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-4 text-xs text-ink-3 font-mono">
            {F.device} · {sentAt} {F.received(state.schedule.meals.length)}
          </motion.p>
        )}
      </div>
    </div>
  );
}
