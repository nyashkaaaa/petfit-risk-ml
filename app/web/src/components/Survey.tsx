import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Answers, Freq } from "../api";
import { Button, Choice, EASE, Eyebrow, Icon, Stepper, type Option } from "./ui";

type Draft = Partial<Answers>;

const FREQ: Option<Freq>[] = [
  { value: "never", label: "Никогда" },
  { value: "rarely", label: "Редко" },
  { value: "sometimes", label: "Иногда" },
  { value: "often", label: "Часто" },
];
const YES_NO: Option<boolean>[] = [
  { value: true, label: "Да" },
  { value: false, label: "Нет" },
];

interface Question {
  key: keyof Answers;
  title: string;
  note?: string;
  render: (d: Draft, set: (k: keyof Answers, v: Answers[keyof Answers]) => void) => ReactNode;
}

function choice<K extends keyof Answers>(key: K, options: Option<Answers[K] & (string | boolean | number)>[]) {
  return (d: Draft, set: (k: keyof Answers, v: Answers[keyof Answers]) => void) => (
    <Choice name={key} options={options} value={d[key] as Answers[K] & (string | boolean | number)} onChange={(v) => set(key, v)} />
  );
}

const STEPS: { title: string; questions: Question[] }[] = [
  {
    title: "О кошке",
    questions: [
      {
        key: "age_years",
        title: "Сколько лет кошке?",
        render: (d, set) => (
          <Stepper label="Возраст" value={d.age_years ?? 4} min={0} max={25} step={0.5} unit="лет" onChange={(v) => set("age_years", v)} />
        ),
      },
      { key: "sex", title: "Пол", render: choice("sex", [{ value: "female", label: "Кошка" }, { value: "male", label: "Кот" }]) },
      { key: "neutered", title: "Кошка стерилизована?", render: choice("neutered", YES_NO) },
      { key: "breed", title: "Порода", render: choice("breed", [{ value: "mixed", label: "Беспородная" }, { value: "purebred", label: "Породистая" }]) },
      {
        key: "weight_kg",
        title: "Сколько весит кошка?",
        note: "Нужно только для расчёта порции. Модель вес не видит: она оценивает риск по привычкам.",
        render: (d, set) => (
          <Stepper label="Вес" value={d.weight_kg ?? 4.5} min={0.5} max={12} step={0.1} unit="кг" onChange={(v) => set("weight_kg", Math.round(v * 10) / 10)} />
        ),
      },
    ],
  },
  {
    title: "Кормление",
    questions: [
      {
        key: "diet_type",
        title: "Чем в основном кормите?",
        render: choice("diet_type", [
          { value: "dry", label: "Сухой корм" },
          { value: "wet", label: "Влажный корм" },
          { value: "mixed", label: "Сухой и влажный" },
          { value: "other", label: "Другое" },
        ]),
      },
      {
        key: "feeding",
        title: "Как часто кормите?",
        render: choice("feeding", [
          { value: "1", label: "1 раз в день" },
          { value: "2", label: "2 раза" },
          { value: "3+", label: "3 и больше" },
          { value: "free", label: "Миска всегда полная" },
        ]),
      },
      { key: "treats", title: "Даёте лакомства?", render: choice("treats", FREQ) },
      { key: "human_food", title: "Даёте еду со своего стола?", render: choice("human_food", FREQ) },
    ],
  },
  {
    title: "Поведение",
    questions: [
      { key: "begs", title: "Кошка выпрашивает еду?", render: choice("begs", FREQ) },
      { key: "gives_in", title: "Если просит, вы обычно даёте?", render: choice("gives_in", YES_NO) },
      {
        key: "play",
        title: "Как часто вы играете с кошкой?",
        render: choice("play", [
          { value: "daily", label: "Каждый день" },
          { value: "weekly", label: "Раз в неделю" },
          { value: "rarely", label: "Редко" },
        ]),
      },
      {
        key: "outdoor",
        title: "Кошка выходит на улицу?",
        render: choice("outdoor", [
          { value: "indoor", label: "Только дома" },
          { value: "yard", label: "Во двор" },
          { value: "street", label: "Гуляет свободно" },
        ]),
      },
    ],
  },
  {
    title: "О вас",
    questions: [
      {
        key: "source",
        title: "Откуда у вас кошка?",
        render: choice("source", [
          { value: "shelter", label: "Приют" },
          { value: "breeder", label: "Заводчик" },
          { value: "friends", label: "От знакомых" },
          { value: "street", label: "С улицы" },
          { value: "petshop", label: "Зоомагазин" },
          { value: "other", label: "Другое" },
        ]),
      },
      {
        key: "chubby_ok",
        title: "Согласны ли вы: «пухлая кошка — счастливая кошка»?",
        note: "1 — совсем не согласен, 5 — полностью согласен",
        render: choice("chubby_ok", [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))),
      },
    ],
  },
];

const DEFAULTS: Draft = { age_years: 4, weight_kg: 4.5 };

export default function Survey({ onDone }: { onDone: (a: Answers) => void }) {
  const [draft, setDraft] = useState<Draft>(DEFAULTS);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);

  const set = (k: keyof Answers, v: Answers[keyof Answers]) => setDraft((d) => ({ ...d, [k]: v }));
  const current = STEPS[step];
  const complete = current.questions.every((q) => draft[q.key] !== undefined);
  const last = step === STEPS.length - 1;
  const progress = (step + (complete ? 1 : 0.5)) / STEPS.length;

  const move = (delta: number) => {
    setDir(delta);
    setStep((s) => s + delta);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="mx-auto max-w-2xl px-5 sm:px-8 pt-6 pb-16">
      <div className="flex items-center justify-between text-sm">
        <Eyebrow>
          Шаг {step + 1} из {STEPS.length}
        </Eyebrow>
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
          className="mt-10"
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
        <Button variant="ghost" onClick={() => move(-1)} className={step === 0 ? "invisible" : ""}>
          <Icon name="left" /> Назад
        </Button>
        <Button
          disabled={!complete}
          onClick={() => (last ? onDone(draft as Answers) : move(1))}
        >
          {last ? "Узнать результат" : "Дальше"} <Icon name="right" />
        </Button>
      </div>
    </div>
  );
}
