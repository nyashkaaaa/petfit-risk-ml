"""Kazakhstan food database and the daily portion calculation."""
from __future__ import annotations

import csv
from functools import lru_cache
from pathlib import Path

from .schemas import Meal, Portion, PortionRequest

FOOD_CSV = Path(__file__).resolve().parent.parent / "data" / "processed" / "kz_food_clean.csv"  # made by notebook 02


def _num(v: str) -> float | None:
    return float(v) if v not in ("", None) else None


@lru_cache
def load_foods() -> list[dict]:
    with FOOD_CSV.open(encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    foods = []
    for r in rows:
        foods.append({
            "food_id": r["food_id"],
            "brand": r["brand"],
            "product": r["product"],
            "product_en": r.get("product_en") or r["product"],
            "form": r["form"],
            "kcal_per_100g": round(float(r["kcal_per_100g"]), 1),  # label value if printed, else Atwater
            "kcal_source": r["kcal_source"],
            "protein_pct": _num(r["protein_pct"]),
            "fat_pct": _num(r["fat_pct"]),
            "carb_pct_me": _num(r["carb_pct_me"]),
            "protein_pct_me": _num(r["protein_pct_me"]),
            "fat_pct_me": _num(r["fat_pct_me"]),
            "shop": r["kz_shop"].split(" ")[0],
        })
    return foods


def get_food(food_id: str) -> dict | None:
    return next((f for f in load_foods() if f["food_id"] == food_id), None)


def energy_factor(age_years: float, neutered: bool, at_risk: bool) -> tuple[float, str]:
    """Multiplier of resting energy (RER). Common textbook values; the owner should confirm with a vet."""
    if age_years < 1:
        return 2.5, "котёнок: растущему организму нужно больше энергии"
    if at_risk:
        return 1.0, "есть риск ожирения: порция на уровне энергии покоя, без запаса"
    if age_years >= 11:
        return 1.1, "пожилая кошка: обмен веществ замедляется"
    if neutered:
        return 1.2, "стерилизованная взрослая кошка"
    return 1.4, "нестерилизованная взрослая кошка"


def meal_times(n: int) -> list[str]:
    if n == 1:
        return ["08:00"]
    start, end = 8 * 60, 20 * 60
    step = (end - start) / (n - 1)
    return [f"{int(start + i * step) // 60:02d}:{int(start + i * step) % 60:02d}" for i in range(n)]


def calc_portion(req: PortionRequest) -> Portion:
    food = get_food(req.food_id)
    if food is None:
        raise KeyError(req.food_id)
    rer = 70 * req.weight_kg ** 0.75
    factor, note = energy_factor(req.age_years, req.neutered, req.at_risk)
    kcal = rer * factor
    grams = kcal / food["kcal_per_100g"] * 100
    per_meal = grams / req.meals
    return Portion(
        food_id=food["food_id"],
        kcal_per_100g=food["kcal_per_100g"],
        kcal_per_day=round(kcal),
        grams_per_day=round(grams, 1),
        factor=factor,
        factor_note=note,
        meals=[Meal(time=t, grams=round(per_meal, 1)) for t in meal_times(req.meals)],
    )
