import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { api, type FeederState, type Food, type Meal, type Portion } from "../api";
import { Button, EASE, Icon } from "./ui";
import { fmt, useLang } from "../i18n";

const POLL_MS = 3000;
const KEY = "petfit-feeder";

/** Every browser has its own feeder; the same id connects a separate device (app/feeder_sim.py). */
function feederId(): string {
  const fresh = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join("");
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved && /^[a-z0-9-]{4,32}$/.test(saved)) return saved;
    window.localStorage.setItem(KEY, fresh);
  } catch {
    // private mode: the id lives until the page is closed
  }
  return fresh;
}
const ID = feederId();

const KIBBLES = Array.from({ length: 18 }, (_, i) => ({
  // deterministic spread so the pile looks the same every time
  landX: 62 + ((i * 37) % 36),
  landY: 176 - (i % 4) * 2.5,
  delay: i * 0.08,
}));

function FeederSvg({ dispensing, online, served, run, fill }: { dispensing: boolean; online: boolean; served: boolean; run: number; fill: number }) {
  const reduce = useReducedMotion();
  const { t } = useLang();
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
      <g clipPath="url(#hopper)">
        <motion.rect
          x="20" width="120" y="0" height="100"
          fill="var(--color-sand)"
          initial={false}
          animate={{ y: 14 + (1 - fill) * 78 }}
          transition={{ duration: 1.6, ease: EASE }}
        />
      </g>
      <path d="M30 14 H130 L112 92 H48 Z" fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" />
      {/* body + chute */}
      <rect x="44" y="92" width="72" height="18" rx="4" fill="var(--color-ink)" />
      <motion.circle cx="104" cy="101" r="3" initial={false}
        animate={{ fill: dispensing ? "var(--color-risk)" : online ? "var(--color-safe)" : "var(--color-ink-3)" }} />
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
      <g clipPath="url(#bowl)">
        <motion.rect
          x="30" width="100" y="162" height="28"
          fill="var(--color-risk)"
          style={{ transformBox: "fill-box", transformOrigin: "bottom" }}
          initial={false}
          animate={{ scaleY: served ? 0.55 : 0 }}
          transition={{ duration: reduce ? 0 : 1.6, ease: EASE, delay: reduce ? 0 : 0.3 }}
          opacity={0.85}
        />
      </g>
      <path d="M36 162 H124 L114 188 H46 Z" fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" />
      <line x1="26" y1="192" x2="134" y2="192" stroke="var(--color-line)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const sameMeals = (a: Meal[], b: Meal[]) =>
  a.length === b.length && a.every((m, i) => m.time === b[i].time && m.grams === b[i].grams);

function MealList({ meals }: { meals: Meal[] }) {
  const { t, lang } = useLang();
  return (
    <ol className="mt-3 space-y-2">
      {meals.map((m) => (
        <li key={m.time} className="flex items-center gap-3 text-sm tabular">
          <span className="w-12 text-ink-2">{m.time}</span>
          <span className="flex-1 h-px bg-line" />
          <span>
            {fmt(m.grams, lang)} {t.common.g}
          </span>
        </li>
      ))}
    </ol>
  );
}

export default function Feeder({ food, portion }: { food: Food; portion: Portion }) {
  const { t, lang } = useLang();
  const F = t.feeder;
  const [state, setState] = useState<FeederState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [run, setRun] = useState(0);
  const [dispensing, setDispensing] = useState(false);
  const lastMeal = useRef<string | null | undefined>(undefined); // undefined: nothing loaded yet
  const timer = useRef<number | undefined>(undefined);
  const request = useRef(0);

  const show = (s: FeederState) => {
    setState(s);
    const meal = s.events.find((e) => e.type === "dispensed")?.uid ?? null;
    if (lastMeal.current !== undefined && meal && meal !== lastMeal.current) {
      setRun((r) => r + 1);
      setDispensing(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setDispensing(false), 2200);
    }
    lastMeal.current = meal;
  };

  useEffect(() => {
    const poll = () => {
      if (document.hidden) return;
      const n = ++request.current;
      // an answer that was overtaken by a newer request is ignored
      api.feeder(ID).then((s) => n === request.current && show(s)).catch(() => undefined);
    };
    poll();
    const id = window.setInterval(poll, POLL_MS);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(timer.current);
      request.current++;
    };
  }, []);

  const act = async (call: () => Promise<FeederState>) => {
    setBusy(true);
    setFailed(false);
    const n = ++request.current;
    try {
      const s = await call();
      if (n === request.current) show(s);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  if (food.form === "wet")
    return (
      <div className="mt-8 pt-8 border-t border-line">
        <p className="text-sm font-medium">{F.schedule}</p>
        <MealList meals={portion.meals} />
        <p className="mt-4 text-sm text-ink-2 bg-sand rounded-xl px-4 py-3 text-pretty">{F.dryOnly}</p>
      </div>
    );

  const sent = state?.schedule ?? null;
  const device = sent ? state?.device ?? null : null;
  const current = sent !== null && sent.food_id === food.food_id && sameMeals(sent.meals, portion.meals);
  const daily = sent ? sent.meals.reduce((sum, m) => sum + m.grams, 0) : 0;
  const command = `python -m app.feeder_sim --id ${ID}${location.port === "8000" || location.port === "5173" ? "" : ` --server ${location.origin}`}`;
  const small = "!h-11 !px-4 text-sm border border-line";

  return (
    <div className="mt-8 pt-8 border-t border-line">
      <div className="grid sm:grid-cols-[180px_1fr] gap-8 items-center">
        <div className="flex justify-center">
          <FeederSvg
            dispensing={dispensing}
            online={state?.online ?? false}
            served={dispensing || (device?.given_today_g ?? 0) > 0}
            run={run}
            fill={device ? device.hopper_g / device.capacity_g : 1}
          />
        </div>
        <div>
          <p className="text-sm font-medium">{F.schedule}</p>
          <MealList meals={portion.meals} />
          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 min-h-12" aria-live="polite">
            {current && !failed ? (
              <span className={`text-sm font-medium flex items-center gap-1.5 ${state?.synced ? "text-safe-ink" : "text-ink-2"}`}>
                {state?.synced && <Icon name="check" size={16} />} {state?.synced ? F.saved : F.waiting}
              </span>
            ) : (
              <>
                <Button onClick={() => act(() => api.feederSchedule(ID, food.food_id, portion.meals))} disabled={busy}>
                  {busy ? F.sending : F.send}
                </Button>
                {failed ? <span className="text-sm text-risk-ink">{F.error}</span> : sent && <span className="text-sm text-ink-2 max-w-[30ch]">{F.changed}</span>}
              </>
            )}
          </div>
        </div>
      </div>

      {sent && device && state && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }} className="mt-8">
          <p className="flex items-center gap-2 text-sm">
            <span className={`size-2 shrink-0 rounded-full ${state.online ? "bg-safe" : "bg-ink-3"}`} aria-hidden />
            <span className="font-medium">{state.online ? F.online : F.offline}</span>
          </p>

          <dl className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-4 text-sm tabular">
            <div>
              <dt className="text-ink-2">{F.hopper}</dt>
              <dd className="mt-1 font-medium">
                {fmt(device.hopper_g, lang, 0)} {t.common.g}
                <span className="block font-normal text-ink-3">{F.daysLeft(Math.floor(device.hopper_g / daily))}</span>
              </dd>
            </div>
            <div>
              <dt className="text-ink-2">{F.today}</dt>
              <dd className="mt-1 font-medium">
                {fmt(device.given_today_g, lang)} / {fmt(daily, lang)} {t.common.g}
              </dd>
            </div>
            <div>
              <dt className="text-ink-2">{F.next}</dt>
              <dd className="mt-1 font-medium">
                {device.next_meal ? `${device.next_meal.at.slice(11, 16)}, ${fmt(device.next_meal.grams, lang)} ${t.common.g}` : "–"}
              </dd>
            </div>
          </dl>

          {device.low && (
            <p className="mt-4 text-sm text-risk-ink bg-risk-soft rounded-xl px-4 py-3">{device.hopper_g < 0.05 ? F.empty : F.low}</p>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button variant="ghost" className={small} disabled={busy} onClick={() => act(() => api.feederCommand(ID, "feed_now"))}>
              {F.feedNow}
            </Button>
            <Button variant="ghost" className={small} disabled={busy} onClick={() => act(() => api.feederCommand(ID, "refill"))}>
              {F.refill}
            </Button>
            {!state.online && state.pending_commands > 0 && <span className="text-sm text-ink-2">{F.queued}</span>}
          </div>

          <p className="mt-6 text-sm font-medium">{F.log}</p>
          <ul className="mt-2 space-y-1.5 text-sm tabular">
            {state.events.slice(0, 5).map((e) => (
              <li key={e.uid} className="flex gap-3">
                <span className="shrink-0 text-ink-3">
                  {e.at.slice(8, 10)}.{e.at.slice(5, 7)} {e.at.slice(11, 16)}
                </span>
                <span className={e.type === "low" || e.type === "empty" ? "text-risk-ink" : "text-ink-2"}>
                  {F.events[e.type](fmt(e.grams ?? 0, lang), e.count ?? 0)}
                </span>
              </li>
            ))}
          </ul>

          <p className="mt-6 text-xs text-ink-3">{state.builtin ? F.builtin : F.external}</p>
          {state.builtin && (
            <details className="mt-2 text-sm text-ink-2">
              <summary className="cursor-pointer py-1">{F.connect}</summary>
              <p className="mt-2 text-pretty">{F.connectText}</p>
              <code className="mt-2 block bg-sand rounded-xl px-4 py-3 text-xs break-all select-all">{command}</code>
            </details>
          )}
        </motion.div>
      )}
    </div>
  );
}
