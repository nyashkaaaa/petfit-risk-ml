import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { api, type Answers, type Factor, type Prediction } from "../api";
import FactorBars from "./FactorBars";
import PortionPlanner from "./PortionPlanner";
import RiskGauge from "./RiskGauge";
import { Card } from "./ui";

/** Advice for factors that push toward risk. Habits only: age, sex and breed cannot be changed. */
const ADVICE: Record<string, string> = {
  "beg.food": "Кормите по расписанию, а не по просьбе. Когда кошка знает время еды, она просит реже.",
  "give.in.beg": "Вместо еды в ответ на просьбу попробуйте игру или ласку: внимание кошке часто важнее корма.",
  "rt.chubby": "Пухлость у кошек связана с диабетом и болезнями суставов. Проверьте фигуру по шкале BCS у ветеринара.",
  "feeding.frq": "Уберите постоянно полную миску: отмеряйте дневную порцию и делите её на 2–4 кормления.",
  "diet_type": "Сухой корм в 5 раз калорийнее влажного на грамм. Отмеряйте его весами, а не на глаз.",
  "frq.snack": "Лакомства считаются в дневную норму. Держите их в пределах 10% калорий.",
  "frq.humanfood": "Еда со стола добавляет калории и соль. Лучше отказаться от неё совсем.",
  "frq.play": "10–15 минут активной игры 2 раза в день заметно увеличивают расход энергии.",
  "indoor": "Домашним кошкам нужны полки, когтеточки и игрушки-кормушки, чтобы больше двигаться.",
  "neuter.status": "После стерилизации кошке нужно примерно на 20–30% меньше калорий. Пересчитайте порцию ниже.",
};

function adviceFor(factors: Factor[]) {
  return factors.filter((f) => f.impact > 0.05 && ADVICE[f.feature]).slice(0, 4);
}

export default function Result({ answers }: { answers: Answers }) {
  const [pred, setPred] = useState<Prediction | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.predict(answers).then(setPred).catch((e: Error) => setError(e.message));
  }, [answers]);

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-5 py-24 text-center">
        <h2 className="text-2xl font-semibold">Сервер не отвечает</h2>
        <p className="mt-3 text-ink-2">
          Запустите API командой <code className="px-1.5 py-0.5 rounded bg-sand text-ink">uvicorn app.api:app</code> и
          обновите страницу.
        </p>
        <p className="mt-4 text-xs text-ink-3">{error}</p>
      </div>
    );
  }

  if (!pred) {
    return (
      <div className="mx-auto max-w-xl px-5 py-32 flex justify-center" aria-live="polite">
        <motion.span
          className="size-3 rounded-full bg-ink"
          animate={{ scale: [1, 1.6, 1], opacity: [1, 0.4, 1] }}
          transition={{ duration: 1, repeat: Infinity }}
        />
        <span className="sr-only">Считаем риск…</span>
      </div>
    );
  }

  const tips = adviceFor(pred.factors);
  const ratio = pred.probability / pred.baseline;

  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8 pt-6 pb-10">
      <h1 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-balance max-w-3xl">
        {pred.at_risk
          ? "Привычки кошки повышают риск ожирения"
          : "Риск ожирения ниже среднего"}
      </h1>
      <p className="mt-4 text-ink-2 text-lg max-w-2xl text-pretty">
        {ratio >= 1.15
          ? `Риск в ${ratio.toFixed(1).replace(".", ",")} раза выше, чем в среднем у кошек в опросе.`
          : ratio <= 0.85
            ? "Риск ниже, чем в среднем у кошек в опросе. Хорошие привычки стоит сохранить."
            : "Риск примерно как в среднем у кошек в опросе."}
      </p>

      <div className="mt-10 grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-5">
        <Card className="p-7 sm:p-8 flex flex-col justify-center">
          <RiskGauge probability={pred.probability} baseline={pred.baseline} atRisk={pred.at_risk} />
          <p className="mt-6 text-sm text-ink-2 text-center text-pretty">
            Вероятность, что владелец оценил бы фигуру кошки на 4–5 баллов из 5 (лишний вес или ожирение).
          </p>
          <p className="mt-3 text-xs text-ink-3 text-center flex items-center justify-center gap-2">
            <span className="inline-block w-3 h-0.5 bg-ink rotate-[-50deg]" aria-hidden />
            черта на шкале: в среднем по опросу, {Math.round(pred.baseline * 100)}%
          </p>
        </Card>
        <Card className="p-7 sm:p-8">
          <h2 className="text-lg font-semibold">Что влияет на оценку</h2>
          <p className="mt-1 text-sm text-ink-2 mb-6">Вклад каждого ответа в предсказание модели</p>
          <FactorBars factors={pred.factors} />
        </Card>
      </div>

      {tips.length > 0 && (
        <section className="mt-16">
          <h2 className="text-2xl font-semibold tracking-tight">Что можно изменить</h2>
          <div className="mt-6 grid sm:grid-cols-2 gap-x-10 gap-y-6">
            {tips.map((t) => (
              <div key={t.feature} className="flex gap-4">
                <span className="mt-2 size-2 shrink-0 rounded-full bg-risk" />
                <div>
                  <p className="font-medium">{t.label}</p>
                  <p className="mt-1 text-ink-2 leading-relaxed text-pretty">{ADVICE[t.feature]}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <PortionPlanner answers={answers} atRisk={pred.at_risk} />

      <p className="mt-16 text-xs text-ink-3">Модель: {pred.model_version}. Порог риска {Math.round(pred.threshold * 100)}%.</p>
    </div>
  );
}
