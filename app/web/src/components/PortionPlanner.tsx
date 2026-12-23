import { useEffect, useMemo, useState } from "react";
import { api, productName, type Answers, type Food, type Portion } from "../api";
import Feeder from "./Feeder";
import { Card, Choice, CountUp } from "./ui";
import { fmt, useLang } from "../i18n";
import FoodSwap from "./FoodSwap";

export default function PortionPlanner({ answers, atRisk }: { answers: Answers; atRisk: boolean }) {
  const { t, lang } = useLang();
  const P = t.portion;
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
    return foods.filter((f) => f.form === form && (!q || `${f.brand} ${f.product} ${f.product_en}`.toLowerCase().includes(q)));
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
      <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">{P.title}</h2>
      <p className="mt-2 text-ink-2 max-w-2xl text-pretty">{P.lead(fmt(answers.weight_kg, lang))}</p>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-5">
        <Card className="p-5 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-center gap-3 justify-between">
            <Choice
              name="food-form"
              value={form}
              onChange={(v) => setForm(v)}
              options={[
                { value: "dry", label: P.dry },
                { value: "wet", label: P.wet },
              ]}
            />
            <input
              type="search"
              placeholder={P.search}
              aria-label={P.searchAria}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-11 px-4 rounded-full border border-line bg-paper text-sm w-full sm:w-44 outline-none focus:border-ink"
            />
          </div>
          <ul className="mt-4 -mx-2 max-h-[360px] overflow-y-auto overscroll-contain" role="listbox" aria-label={P.listAria}>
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
                      <span className={`block text-xs truncate ${active ? "text-paper/70" : "text-ink-3"}`}>{productName(f, lang)}</span>
                    </span>
                    <span className={`text-sm tabular shrink-0 ${active ? "text-paper/80" : "text-ink-2"}`}>
                      {Math.round(f.kcal_per_100g)} {t.common.kcal}
                    </span>
                  </button>
                </li>
              );
            })}
            {foods.length > 0 && list.length === 0 && <li className="px-3 py-6 text-sm text-ink-3">{P.notFound}</li>}
            {foods.length === 0 && <li className="px-3 py-6 text-sm text-ink-3">{P.loading}</li>}
          </ul>
        </Card>

        <Card className="p-6 sm:p-8">
          {failed ? (
            <div className="h-full min-h-[280px] grid place-items-center text-center">
              <p className="max-w-[34ch] text-ink-2">
                {P.failed}
              </p>
            </div>
          ) : !food || !portion ? (
            <div className="h-full min-h-[280px] grid place-items-center text-center text-ink-3">
              <p className="max-w-[30ch]">{P.pick}</p>
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-end justify-between gap-6">
                <div>
                  <p className="text-sm text-ink-2">
                    {food.brand} · {productName(food, lang)}
                  </p>
                  <p className="mt-2 text-6xl font-semibold tracking-tight">
                    <CountUp value={portion.grams_per_day} />
                    <span className="text-2xl text-ink-3 font-medium">{P.perDay}</span>
                  </p>
                  <p className="mt-2 text-sm text-ink-2 tabular">
                    {portion.kcal_per_day} {t.common.kcal} · {Math.round(portion.kcal_per_100g)} {t.common.kcal} {P.per100}
                    {food.kcal_source === "atwater" && P.atwater}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-ink-2 mb-2">{P.meals}</p>
                  <Choice name="meals" value={meals} onChange={setMeals} options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))} />
                </div>
              </div>
              <p className="mt-6 text-sm text-ink-2 bg-sand rounded-xl px-4 py-3 text-pretty">
                {P.factor(fmt(portion.factor, lang), P.notes[String(portion.factor)] ?? portion.factor_note)}
              </p>
              {form === "dry" && food.carb_pct_me > 38 && (
                <p className="mt-2 text-sm text-risk-ink bg-risk-soft rounded-xl px-4 py-3 text-pretty">
                  {P.carbs(Math.round(food.carb_pct_me))}
                </p>
              )}
              {atRisk && <FoodSwap food={food} foods={foods} portion={portion} onPick={setFoodId} />}
              <Feeder food={food} portion={portion} />
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}
