import { productName, type Food, type Portion } from "../api";
import { useLang } from "../i18n";

/**
 * Lower-carb foods of the same form from the Kazakhstan food database, shown for cats at risk.
 * The daily calories stay the same; only the grams change, so the cat gets more energy from protein.
 */
export default function FoodSwap({ food, foods, portion, onPick }: {
  food: Food; foods: Food[]; portion: Portion; onPick: (id: string) => void;
}) {
  const { t, lang } = useLang();
  const P = t.portion;
  const alts = foods
    .filter((f) => f.form === food.form && f.carb_pct_me < food.carb_pct_me - 5)
    .sort((a, b) => a.carb_pct_me - b.carb_pct_me || b.protein_pct_me - a.protein_pct_me)
    .slice(0, 3);
  if (alts.length === 0) return null;

  const gramsNow = Math.round((portion.kcal_per_day / food.kcal_per_100g) * 100);
  return (
    <div className="mt-4 rounded-xl border border-line p-4">
      <p className="text-sm font-medium">{P.swapTitle}</p>
      <p className="mt-1 text-xs text-ink-3 text-pretty">{P.swapNote(portion.kcal_per_day)}</p>
      <ul className="mt-3 space-y-2">
        {alts.map((f) => {
          const grams = Math.round((portion.kcal_per_day / f.kcal_per_100g) * 100);
          const diff = grams - gramsNow;
          return (
            <li key={f.food_id} className="flex items-center gap-3 text-sm">
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{f.brand} · {productName(f, lang)}</p>
                <p className="text-xs text-ink-3">
                  {P.swapCarbs(Math.round(food.carb_pct_me), Math.round(f.carb_pct_me))} · {grams} {t.common.g}
                  {diff !== 0 && ` (${diff > 0 ? "+" : "−"}${Math.abs(diff)} ${t.common.g})`}
                </p>
              </div>
              <button type="button" onClick={() => onPick(f.food_id)}
                className="h-8 px-3 rounded-full border border-line text-xs font-medium hover:border-ink-3 shrink-0">
                {P.swapPick}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
