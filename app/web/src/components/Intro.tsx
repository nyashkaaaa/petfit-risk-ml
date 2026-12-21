import { motion } from "motion/react";
import { Button, Card, EASE, Eyebrow, Icon } from "./ui";
import RiskGauge from "./RiskGauge";

// One authored entrance on this page: copy rises, then the example card settles and its bars fill.
const rise = (delay: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, ease: EASE, delay },
});

const DATA = [
  {
    title: "Опрос владельцев",
    text: "1 390 кошек из Австралии, 116 вопросов о кормлении, поведении и уходе. У каждой четвёртой (336 кошек) владелец отметил лишний вес.",
  },
  {
    title: "Проверка цели",
    text: "У 834 кошек фигуру оценил ещё и ветеринар. Владелец и врач согласны в 92% случаев, поэтому оценке владельца можно доверять.",
  },
  {
    title: "Корма Казахстана",
    text: "36 кормов 10 брендов из магазинов czv.kz и satu.kz: калорийность и доля белков, жиров и углеводов для расчёта порции.",
  },
];

const STEPS = [
  { title: "Ответьте на 14 вопросов", text: "О кормлении, поведении и образе жизни. Вес кошки модель не видит: риск оценивается по привычкам, до того как вес вырос." },
  { title: "Получите оценку риска", text: "Модель показывает вероятность и объясняет, какие привычки повышают риск, а какие снижают." },
  { title: "Настройте кормушку", text: "Выберите корм, и PetFit рассчитает дневную порцию в граммах и отправит расписание в умную кормушку." },
];

const EXAMPLE: [string, number][] = [
  ["Выпрашивает еду", 0.7],
  ["Миска всегда полная", 0.45],
  ["Играет каждый день", -0.25],
];

export default function Intro({ onStart }: { onStart: () => void }) {
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <section className="grid lg:grid-cols-[1.15fr_1fr] gap-12 lg:gap-16 items-center pt-12 sm:pt-20 pb-24">
        <div>
          <motion.h1
            {...rise(0)}
            className="text-[2.6rem] sm:text-6xl font-semibold tracking-[-0.03em] leading-[1.02] text-balance"
          >
            Заметить лишний вес до того, как он появился
          </motion.h1>
          <motion.p {...rise(0.06)} className="mt-6 text-lg text-ink-2 max-w-xl text-pretty leading-relaxed">
            PetFit оценивает риск ожирения у кошки по ответам владельца, объясняет главные причины и рассчитывает дневную
            порцию из корма, который вы покупаете.
          </motion.p>
          <motion.div {...rise(0.12)} className="mt-9 flex flex-wrap items-center gap-4">
            <Button onClick={onStart}>
              Пройти тест
              <Icon name="right" />
            </Button>
            <span className="text-sm text-ink-3">около 2 минут, без регистрации</span>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20, rotate: -1.5 }}
          animate={{ opacity: 1, y: 0, rotate: -1.5 }}
          transition={{ duration: 0.7, ease: EASE, delay: 0.15 }}
        >
          <Card className="p-7 shadow-[0_24px_48px_-24px_rgb(27_26_23/0.22)]">
            <div className="flex items-center justify-between">
              <Eyebrow>Пример результата</Eyebrow>
              <span className="text-xs text-ink-3">Барсик, 7 лет</span>
            </div>
            <RiskGauge probability={0.62} baseline={0.24} atRisk compact />
            <div className="mt-3 space-y-2.5">
              {EXAMPLE.map(([label, v], i) => (
                <div key={label} className="flex items-center gap-3 text-sm">
                  <span className="w-40 text-ink-2 truncate">{label}</span>
                  <div className="flex-1 h-2 rounded-full bg-sand overflow-hidden">
                    <motion.div
                      className={`h-full rounded-full origin-left ${v > 0 ? "bg-risk" : "bg-safe"}`}
                      style={{ width: `${Math.abs(v) * 120}%` }}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.7, ease: EASE, delay: 0.75 + i * 0.07 }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </motion.div>
      </section>

      <section className="border-t border-line pt-14 pb-6 grid lg:grid-cols-[1fr_2fr] gap-8 lg:gap-16">
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-balance">На чём построен PetFit</h2>
        <dl className="divide-y divide-line">
          {DATA.map((d) => (
            <div key={d.title} className="grid sm:grid-cols-[180px_1fr] gap-1 sm:gap-6 py-5 first:pt-0">
              <dt className="font-medium">{d.title}</dt>
              <dd className="text-ink-2 leading-relaxed text-pretty max-w-[60ch]">{d.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="border-t border-line mt-12 pt-14 pb-20 grid lg:grid-cols-[1fr_2fr] gap-8 lg:gap-16">
        <div>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">Как это работает</h2>
          <Button onClick={onStart} className="mt-8 hidden lg:inline-flex">
            Начать <Icon name="right" />
          </Button>
        </div>
        <ol className="grid md:grid-cols-3 gap-10">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              {/* the number carries the order of the steps */}
              <span className="grid place-items-center size-8 rounded-full bg-ink text-paper text-sm font-medium tabular">{i + 1}</span>
              <h3 className="mt-4 text-lg font-semibold tracking-tight">{s.title}</h3>
              <p className="mt-2 text-ink-2 leading-relaxed text-pretty">{s.text}</p>
            </li>
          ))}
        </ol>
        <Button onClick={onStart} className="lg:hidden justify-self-start">
          Начать <Icon name="right" />
        </Button>
      </section>
    </div>
  );
}
