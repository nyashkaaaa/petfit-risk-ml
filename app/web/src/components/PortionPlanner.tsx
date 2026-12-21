import { useEffect, useMemo, useState } from "react";
import { api, type Answers, type Food, type Portion } from "../api";
import Feeder from "./Feeder";
import { Card, Choice, CountUp } from "./ui";

export default function PortionPlanner({ answers, atRisk }: { answers: Answers; atRisk: boolean }) {
  const [foods, setFoods] = useState<Food[]>([]);
  const [form, setForm] = useState<"dry" | "wet">(answers.diet_type === "wet" ? "wet" : "dry");
  const [query, setQuery] = useState("");
  const [foodId, setFoodId] = useState<string | null>(null);
  const [meals, setMeals] = useState(3);
  const [portion, setPortion] = useState<Portion | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api.foods().then(setFoods).catch(() => setFoods([]));
  }, []);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return foods.filter((f) => f.form === form && (!q || `${f.brand} ${f.product}`.toLowerCase().includes(q)));
  }, [foods, form, query]);

  const food = foods.find((f) => f.food_id === foodId) ?? null;

  useEffect(() => {
    if (!foodId) return;
    api
      .portion({ weight_kg: answers.weight_kg, age_years: answers.age_years, neutered: answers.neutered, at_risk: atRisk, food_id: foodId, meals })
      .then((p) => {
        setPortion(p);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, [foodId, meals, answers, atRisk]);

  return (
    <section className="mt-20" id="portion">
      <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">Сколько давать в день</h2>
      <p className="mt-2 text-ink-2 max-w-2xl text-pretty">
        Выберите корм, который покупаете. Порция считается от энергии покоя кошки весом {answers.weight_kg.toLocaleString("ru-RU")} кг
        и калорийности корма.
      </p>

      <div className="mt-8 grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-5">
        <Card className="p-5 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-center gap-3 justify-between">
            <Choice
              name="food-form"
              value={form}
              onChange={(v) => setForm(v)}
              options={[
                { value: "dry", label: "Сухой" },
                { value: "wet", label: "Влажный" },
              ]}
            />
            <input
              type="search"
              placeholder="Бренд или вкус"
              aria-label="Поиск корма"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-11 px-4 rounded-full border border-line bg-paper text-sm w-full sm:w-44 outline-none focus:border-ink"
            />
          </div>
          <ul className="mt-4 -mx-2 max-h-[360px] overflow-y-auto overscroll-contain" role="listbox" aria-label="Корма">
            {list.map((f) => {
              const active = f.food_id === foodId;
              return (
                <li key={f.food_id}>
                  <button
                    role="option"
                    aria-selected={active}
                    onClick={() => setFoodId(f.food_id)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-4 transition-colors duration-150 ${
                      active ? "bg-ink text-paper" : "hover:bg-sand"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{f.brand}</span>
                      <span className={`block text-xs truncate ${active ? "text-paper/70" : "text-ink-3"}`}>{f.product}</span>
                    </span>
                    <span className={`text-sm tabular shrink-0 ${active ? "text-paper/80" : "text-ink-2"}`}>
                      {Math.round(f.kcal_per_100g)} ккал
                    </span>
                  </button>
                </li>
              );
            })}
            {foods.length > 0 && list.length === 0 && <li className="px-3 py-6 text-sm text-ink-3">Ничего не найдено</li>}
            {foods.length === 0 && <li className="px-3 py-6 text-sm text-ink-3">Загружаем корма…</li>}
          </ul>
        </Card>

        <Card className="p-6 sm:p-8">
          {failed ? (
            <div className="h-full min-h-[280px] grid place-items-center text-center">
              <p className="max-w-[34ch] text-ink-2">
                Не удалось рассчитать порцию. Проверьте, что API запущен, и выберите корм ещё раз.
              </p>
            </div>
          ) : !food || !portion ? (
            <div className="h-full min-h-[280px] grid place-items-center text-center text-ink-3">
              <p className="max-w-[30ch]">Выберите корм в списке, и здесь появится дневная порция</p>
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-end justify-between gap-6">
                <div>
                  <p className="text-sm text-ink-2">
                    {food.brand} · {food.product}
                  </p>
                  <p className="mt-2 text-6xl font-semibold tracking-tight">
                    <CountUp value={portion.grams_per_day} />
                    <span className="text-2xl text-ink-3 font-medium"> г в день</span>
                  </p>
                  <p className="mt-2 text-sm text-ink-2 tabular">
                    {portion.kcal_per_day} ккал · {Math.round(portion.kcal_per_100g)} ккал на 100 г
                    {food.kcal_source === "atwater" && " (рассчитано по формуле Этуотера)"}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-ink-2 mb-2">Кормлений в день</p>
                  <Choice name="meals" value={meals} onChange={setMeals} options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))} />
                </div>
              </div>
              <p className="mt-6 text-sm text-ink-2 bg-sand rounded-xl px-4 py-3 text-pretty">
                Коэффициент {portion.factor.toLocaleString("ru-RU")}: {portion.factor_note}. Норму стоит согласовать с ветеринаром.
              </p>
              {form === "dry" && food.carb_pct_me > 38 && (
                <p className="mt-2 text-sm text-risk-ink bg-risk-soft rounded-xl px-4 py-3 text-pretty">
                  В этом корме {Math.round(food.carb_pct_me)}% энергии из углеводов, это выше среднего для сухих кормов (33%).
                </p>
              )}
              <Feeder food={food} portion={portion} />
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}
