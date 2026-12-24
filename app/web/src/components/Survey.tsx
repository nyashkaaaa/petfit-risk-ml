import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Answers, CatColor, Freq } from "../api";
import { CatColorContext, PALETTE } from "../catColor";
import { useLang } from "../i18n";
import Cat, { Bubble, type Mood } from "./Cat";
import { Button, Choice, EASE, Eyebrow, Icon, Stepper, type Option } from "./ui";

type Draft = Partial<Answers>;
type Setter = (k: keyof Answers, v: Answers[keyof Answers]) => void;

interface Question {
  key: keyof Answers;
  title: string;
  note?: string;
  render: (d: Draft, set: Setter) => ReactNode;
}

function choice<K extends keyof Answers>(key: K, options: Option<Answers[K] & (string | boolean | number)>[]) {
  return (d: Draft, set: Setter) => (
    <Choice name={key} options={options} value={d[key] as Answers[K] & (string | boolean | number)} onChange={(v) => set(key, v)} />
  );
}

const DEFAULTS: Draft = { age_years: 4, weight_kg: 4.5, cat_name: "", cat_color: "black" };
const COLORS: CatColor[] = ["black", "grey", "white", "ginger", "cream"];
const MUCH = (f?: Freq) => f === "sometimes" || f === "often";

/**
 * How round the companion cat looks while the owner answers. This is only an animation:
 * a rough hand-made score from the answers, not the model (the model runs on the result page).
 */
function chubFromDraft(d: Draft) {
  let c = 0.3;
  if (d.begs === "often") c += 0.14;
  else if (d.begs === "sometimes") c += 0.07;
  if (d.gives_in) c += 0.08;
  if (d.feeding === "free") c += 0.12;
  if (d.treats === "often") c += 0.08;
  if (d.human_food === "often") c += 0.06;
  if (d.play === "rarely") c += 0.1;
  if (d.play === "daily") c -= 0.1;
  if (d.diet_type === "dry") c += 0.05;
  if (d.chubby_ok && d.chubby_ok >= 4) c += 0.06;
  return Math.min(0.95, Math.max(0.05, c));
}

/** The cat's line and mood after the last answer. */
function react(key: keyof Answers | null, d: Draft, t: ReturnType<typeof useLang>["t"]): [string, Mood] {
  const c = t.cat(d.sex ?? "female");
  const name = (d.cat_name ?? "").trim();
  switch (key) {
    case "cat_name":
      return [c.named(name), "happy"];
    case "cat_color":
      return [c.color, "happy"];
    case "age_years":
      return [c.age(d.age_years ?? 4), (d.age_years ?? 4) >= 11 ? "sleepy" : "happy"];
    case "sex":
      return [d.sex === "male" ? c.male : c.female, "happy"];
    case "neutered":
      return [d.neutered ? c.neuteredYes : c.neuteredNo, "idle"];
    case "breed":
      return [d.breed === "mixed" ? c.breedMixed : c.breedPure, "happy"];
    case "weight_kg":
      return [c.weight, "idle"];
    case "diet_type":
      return [d.diet_type === "dry" ? c.dry : d.diet_type === "wet" ? c.wet : c.mixedDiet, "eat"];
    case "feeding":
      return [d.feeding === "free" ? c.free : c.scheduled, d.feeding === "free" ? "scared" : "happy"];
    case "treats":
      return [MUCH(d.treats) ? c.treatsMuch : c.treatsLittle, d.treats === "often" ? "scared" : MUCH(d.treats) ? "eat" : "happy"];
    case "human_food":
      return [MUCH(d.human_food) ? c.tableMuch : c.tableLittle, d.human_food === "often" ? "scared" : MUCH(d.human_food) ? "eat" : "idle"];
    case "begs":
      return [MUCH(d.begs) ? c.begsMuch : c.begsLittle, d.begs === "often" ? "scared" : MUCH(d.begs) ? "eat" : "idle"];
    case "gives_in":
      return [d.gives_in ? c.givesInYes : c.givesInNo, d.gives_in ? "scared" : "play"];
    case "play":
      return [d.play === "daily" ? c.playDaily : c.playRarely, d.play === "daily" ? "play" : d.play === "rarely" ? "scared" : "idle"];
    case "outdoor":
      return [d.outdoor === "indoor" ? c.indoor : c.outside, d.outdoor === "indoor" ? "idle" : "play"];
    case "source":
      return [c.source, "happy"];
    case "chubby_ok":
      return [(d.chubby_ok ?? 3) >= 4 ? c.chubbyHigh : c.chubbyLow, (d.chubby_ok ?? 3) >= 4 ? "scared" : "happy"];
    default:
      return [c.hello(name), "idle"];
  }
}

export default function Survey({ initial, onDone }: { initial: Answers | null; onDone: (a: Answers) => void }) {
  const { t } = useLang();
  const S = t.survey;
  const [draft, setDraft] = useState<Draft>(initial ?? DEFAULTS);
  const [step, setStep] = useState<number>(() => (initial ? (window.history.state?.step ?? 0) : 0));
  const [dir, setDir] = useState(1);
  const [lastKey, setLastKey] = useState<keyof Answers | null>(null);
  const [bump, setBump] = useState(0); // every answer makes a scared cat jump again

  const set: Setter = (k, v) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setLastKey(k);
    setBump((b) => b + 1);
  };

  const sex = draft.sex ?? "female";
  const STEPS = useMemo<{ title: string; questions: Question[] }[]>(() => {
    const Q = S.q(sex); // in Russian the questions say "кот" or "кошка"
    const FREQ: Option<Freq>[] = (["never", "rarely", "sometimes", "often"] as Freq[]).map((v) => ({ value: v, label: t.freq[v] }));
    const YES_NO: Option<boolean>[] = [
      { value: true, label: t.yes },
      { value: false, label: t.no },
    ];
    const a = S.a;
    return [
      {
        title: S.steps.cat,
        questions: [
          {
            key: "cat_name",
            title: Q.name,
            note: Q.nameNote,
            render: (d, set) => (
              <input
                type="text"
                value={d.cat_name ?? ""}
                maxLength={24}
                placeholder={Q.namePlaceholder}
                aria-label={Q.name}
                onChange={(e) => set("cat_name", e.target.value)}
                className="h-11 w-full max-w-xs rounded-full border border-line bg-card px-4 text-[15px] outline-none focus:border-ink"
              />
            ),
          },
          { key: "sex", title: Q.sex, render: choice("sex", [{ value: "female", label: a.female }, { value: "male", label: a.male }]) },
          {
            key: "cat_color",
            title: Q.color,
            note: Q.colorNote,
            render: choice("cat_color", COLORS.map((col) => ({ value: col, label: a.colors[col], swatch: PALETTE[col].swatch }))),
          },
          {
            key: "age_years",
            title: Q.age,
            render: (d, set) => (
              <Stepper label={Q.age} value={d.age_years ?? 4} min={0} max={25} step={0.5} unit={t.common.years} onChange={(v) => set("age_years", v)} />
            ),
          },
          { key: "neutered", title: Q.neutered, render: choice("neutered", YES_NO) },
          { key: "breed", title: Q.breed, render: choice("breed", [{ value: "mixed", label: a.mixed }, { value: "purebred", label: a.purebred }]) },
          {
            key: "weight_kg",
            title: Q.weight,
            note: Q.weightNote,
            render: (d, set) => (
              <Stepper label={Q.weight} value={d.weight_kg ?? 4.5} min={0.5} max={12} step={0.1} unit={t.common.kg}
                onChange={(v) => set("weight_kg", Math.round(v * 10) / 10)} />
            ),
          },
        ],
      },
      {
        title: S.steps.food,
        questions: [
          {
            key: "diet_type",
            title: Q.diet,
            render: choice("diet_type", [
              { value: "dry", label: a.dry },
              { value: "wet", label: a.wet },
              { value: "mixed", label: a.mixedDiet },
              { value: "other", label: a.other },
            ]),
          },
          {
            key: "feeding",
            title: Q.feeding,
            render: choice("feeding", [
              { value: "1", label: a.f1 },
              { value: "2", label: a.f2 },
              { value: "3+", label: a.f3 },
              { value: "free", label: a.free },
            ]),
          },
          { key: "treats", title: Q.treats, render: choice("treats", FREQ) },
          { key: "human_food", title: Q.humanFood, render: choice("human_food", FREQ) },
        ],
      },
      {
        title: S.steps.behaviour,
        questions: [
          { key: "begs", title: Q.begs, render: choice("begs", FREQ) },
          { key: "gives_in", title: Q.givesIn, render: choice("gives_in", YES_NO) },
          {
            key: "play",
            title: Q.play,
            render: choice("play", [
              { value: "daily", label: a.daily },
              { value: "weekly", label: a.weekly },
              { value: "rarely", label: a.rarely },
            ]),
          },
          {
            key: "outdoor",
            title: Q.outdoor,
            render: choice("outdoor", [
              { value: "indoor", label: a.indoor },
              { value: "yard", label: a.yard },
              { value: "street", label: a.street },
            ]),
          },
        ],
      },
      {
        title: S.steps.owner,
        questions: [
          {
            key: "source",
            title: Q.source,
            render: choice("source", [
              { value: "shelter", label: a.shelter },
              { value: "breeder", label: a.breeder },
              { value: "friends", label: a.friends },
              { value: "street", label: a.streetSrc },
              { value: "petshop", label: a.petshop },
              { value: "other", label: a.other },
            ]),
          },
          {
            key: "chubby_ok",
            title: Q.chubby,
            note: Q.chubbyNote,
            render: choice("chubby_ok", [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))),
          },
        ],
      },
    ];
  }, [t, S, sex]);

  const current = STEPS[step];
  const complete = current.questions.every((q) => draft[q.key] !== undefined);
  const last = step === STEPS.length - 1;
  const progress = (step + (complete ? 1 : 0.5)) / STEPS.length;
  const [line, mood] = react(lastKey, draft, t);
  const chub = chubFromDraft(draft);

  const next = () => {
    window.history.pushState({ view: "survey", step: step + 1 }, "");
    setDir(1);
    setStep(step + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Every step is a history entry, so the phone's Back button returns to the previous step.
  const firstIncomplete = STEPS.findIndex((s) => s.questions.some((q) => draft[q.key] === undefined));
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      if (e.state?.view !== "survey") return;
      const to = Math.min(e.state.step ?? 0, firstIncomplete < 0 ? STEPS.length - 1 : firstIncomplete);
      setDir(to < step ? -1 : 1);
      setStep(to);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [step, firstIncomplete, STEPS.length]);

  return (
    <CatColorContext.Provider value={draft.cat_color ?? "black"}>
    <div className="mx-auto max-w-5xl px-5 sm:px-8 pt-6 pb-16 grid lg:grid-cols-[minmax(0,1fr)_300px] gap-x-14">
      <div className="min-w-0">
        <div className="flex items-center justify-between text-sm">
          <Eyebrow>{S.step(step + 1, STEPS.length)}</Eyebrow>
          <div className="hidden sm:flex gap-5 text-ink-3">
            {STEPS.map((s, i) => (
              <span key={s.title} className={i === step ? "text-ink font-medium" : ""}>
                {s.title}
              </span>
            ))}
          </div>
        </div>
        <div className="mt-3 h-1 rounded-full bg-sand overflow-hidden">
          <motion.div className="h-full bg-ink rounded-full origin-left" animate={{ scaleX: progress }} initial={false}
            transition={{ duration: 0.5, ease: EASE }} />
        </div>

        {/* small companion on phones, above the questions */}
        <div className="lg:hidden mt-6 flex items-end gap-3">
          <Cat chub={chub} mood={mood} bump={bump} size={96} label="PetFit cat" />
          <Bubble text={line} className="flex-1 mb-6" />
        </div>

        <AnimatePresence mode="wait" custom={dir}>
          <motion.section
            key={step}
            custom={dir}
            initial="enter"
            animate="center"
            exit="exit"
            variants={{
              enter: (d: number) => ({ opacity: 0, x: d * 24 }),
              center: { opacity: 1, x: 0, transition: { duration: 0.35, ease: EASE } },
              exit: (d: number) => ({ opacity: 0, x: d * -24, transition: { duration: 0.18 } }),
            }}
            className="mt-8 lg:mt-10"
          >
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.025em]">{current.title}</h2>
            <div className="mt-10 space-y-10">
              {current.questions.map((q) => (
                <fieldset key={q.key}>
                  <legend className="text-lg font-medium">{q.title}</legend>
                  {q.note && <p className="mt-1 text-sm text-ink-2 max-w-prose">{q.note}</p>}
                  <div className="mt-4">{q.render(draft, set)}</div>
                </fieldset>
              ))}
            </div>
          </motion.section>
        </AnimatePresence>

        <div className="mt-14 flex items-center justify-between">
          <Button variant="ghost" onClick={() => window.history.back()} className={step === 0 ? "invisible" : ""}>
            <Icon name="left" /> {S.back}
          </Button>
          <Button disabled={!complete} onClick={() => (last ? onDone({ ...draft, cat_name: (draft.cat_name ?? "").trim() } as Answers) : next())}>
            {last ? S.finish : S.next} <Icon name="right" />
          </Button>
        </div>
      </div>

      {/* companion on wide screens, sticks while the page scrolls */}
      <aside className="hidden lg:block">
        <div className="sticky top-24 pt-16">
          <Bubble text={line} />
          <div className="mt-4 flex justify-center">
            <Cat chub={chub} mood={mood} bump={bump} size={250} label="PetFit cat" />
          </div>
        </div>
      </aside>
    </div>
    </CatColorContext.Provider>
  );
}
