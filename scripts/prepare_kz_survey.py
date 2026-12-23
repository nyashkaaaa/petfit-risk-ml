"""Convert the PetFit Google Forms export (Kazakhstan owners) into the format of the model.

Input : data/raw/kz_owner_survey_raw.xlsx  (export as is, Russian answers)
Output: data/processed/kz_owner_survey.csv  (the 14 API fields + owner BCS + extra answers)

Run from the repo root:  python scripts/prepare_kz_survey.py

Notes on the mapping (also listed as limitations in the report):
- "source" (where the cat came from) was not asked: filled with "shelter", the most common answer in training.
- Treats and table food were one question: the same answer is used for both "treats" and "human_food".
- Begging frequency was not asked separately: every "begs" answer becomes "sometimes".
- "chubby_ok" uses the question "A little extra weight is normal for a cat" (1-5).
- owner_bcs is the owner's choice of picture (1-5); owner_overweight = BCS 4-5, the same rule as the training target.
"""
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw" / "kz_owner_survey_raw.xlsx"
OUT = ROOT / "data" / "processed" / "kz_owner_survey.csv"

# question number -> short English column name (questions are matched by their number, not full text)
QUESTIONS = {
    "1.": "age_raw", "2.": "sex_raw", "3.": "neuter_raw", "4.": "breed_raw", "5.": "weight_kg",
    "6.": "bcs_raw", "7.": "diet_raw", "8.": "brand_raw", "9а.": "dry_g_per_day", "9б.": "wet_packs_per_day",
    "10.": "feeding_raw", "11.": "treats_raw", "12.": "begs_raw", "13.": "outdoor_raw", "14.": "hunts",
    "15.": "play_raw", "16.": "hours_together", "17.": "chubby_ok", "18.": "vet_last_year",
}

BRANDS = {  # keyword in the answer -> brand name as in the KZ food database
    "whiskas": "Whiskas", "вискас": "Whiskas", "уискас": "Whiskas", "вискис": "Whiskas",
    "kitekat": "Kitekat", "китекат": "Kitekat", "felix": "Felix", "royal": "Royal Canin", "роял": "Royal Canin",
    "proplan": "Pro Plan", "pro plan": "Pro Plan", "проплан": "Pro Plan", "purina one": "Purina One",
    "purina onе": "Purina One", "gourmet": "Gourmet", "monge": "Monge", "probalance": "ProBalance",
    "kiskis": "KisKis", "холистик": "Holistic (no brand)",
}
HOMEMADE = ["домашн", "мясо", "молоко", "уйдын", "үйдің"]


def norm(s) -> str:
    return str(s).strip().lower().replace("–", "-").replace("—", "-")


def brand(s):
    """First brand mentioned in the answer, 'homemade' for home food, NaN for empty or unclear answers."""
    if pd.isna(s):
        return np.nan
    t = norm(s)
    hits = [(t.find(k), b) for k, b in BRANDS.items() if k in t]
    if hits:
        return min(hits)[1]
    if any(k in t for k in HOMEMADE):
        return "homemade"
    return np.nan  # "0", "Нет", "Не знаю", "." and similar


def map_by(s, rules: list[tuple[str, object]], default=np.nan):
    """First rule whose text is found in the answer."""
    t = norm(s)
    for key, value in rules:
        if key in t:
            return value
    return default


def main():
    raw = pd.read_excel(RAW)
    cols = {}
    for c in raw.columns:
        for num, name in QUESTIONS.items():
            if str(c).strip().startswith(num):
                cols[c] = name
    d = raw.rename(columns=cols)[list(QUESTIONS.values())].copy()

    out = pd.DataFrame(index=d.index)
    out["age_years"] = d["age_raw"].astype(float)
    out["sex"] = d["sex_raw"].map({"Кот": "male", "Кошка": "female"})
    out["neutered"] = ~d["neuter_raw"].astype(str).str.startswith("Нет")
    out["breed"] = d["breed_raw"].map(lambda s: map_by(s, [("беспород", "mixed"), ("обычн", "mixed"), ("домаш", "mixed"),
                                                          ("domestic", "mixed"), ("не зна", "mixed")], default="purebred"))
    out["source"] = "shelter"
    out["outdoor"] = d["outdoor_raw"].map(lambda s: map_by(s, [("только дома", "indoor"), ("под присмотром", "yard"), ("свободно", "street")]))
    out["diet_type"] = d["diet_raw"].map(lambda s: map_by(s, [("смешан", "mixed"), ("домашн", "other"), ("влажн", "wet"), ("сух", "dry")]))
    out["feeding"] = d["feeding_raw"].map(lambda s: map_by(s, [("свободн", "free"), ("3 раза", "3+"), ("2 раза", "2"), ("1 раз", "1")]))
    treats = d["treats_raw"].map(lambda s: map_by(s, [("никогда", "never"), ("реже раза", "rarely"), ("1-3 раза", "sometimes"),
                                                     ("каждый день", "often"), ("несколько раз в день", "often")]))
    out["treats"] = treats
    out["human_food"] = treats
    out["begs"] = d["begs_raw"].map(lambda s: "never" if norm(s).startswith("не выпрашивает") else "sometimes")
    out["gives_in"] = d["begs_raw"].map(lambda s: map_by(s, [("почти всегда даю", True), ("иногда даю", True)], default=False))
    out["play"] = d["play_raw"].map(lambda s: map_by(s, [("каждый день", "daily"), ("несколько раз в неделю", "weekly"),
                                                        ("раз в неделю или реже", "rarely"), ("почти никогда", "rarely")]))
    out["chubby_ok"] = d["chubby_ok"].astype(int)

    out["weight_kg"] = d["weight_kg"].astype(float)
    out["owner_bcs"] = d["bcs_raw"].astype(str).str[0].astype(int)
    out["owner_overweight"] = (out["owner_bcs"] >= 4).astype(int)
    out["brand"] = d["brand_raw"].map(brand)
    for c in ["dry_g_per_day", "wet_packs_per_day", "hunts", "hours_together", "vet_last_year"]:
        out[c] = d[c]

    # missing sex (2 answers): most common answer in this survey
    out["imputed"] = np.where(out["sex"].isna(), "sex", "")
    out["sex"] = out["sex"].fillna(out["sex"].mode()[0])

    # answers that look like typos; kept, but flagged for the report
    flags = pd.Series("", index=out.index)
    flags[out["age_years"] > 22] += "age>22;"
    flags[out["weight_kg"] >= 10] += "weight>=10kg;"
    flags[out["dry_g_per_day"] >= 200] += "dry>=200g;"
    out["check"] = flags

    model_cols = ["age_years", "sex", "neutered", "breed", "source", "outdoor", "diet_type", "feeding",
                  "treats", "human_food", "begs", "gives_in", "play", "chubby_ok"]
    bad = out[model_cols].isna().any(axis=1)
    if bad.any():
        print("Answers that could not be mapped (fix the rules above):")
        print(d.loc[bad])
        raise SystemExit(1)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(OUT, index=False, encoding="utf-8")
    print(f"Saved {OUT} ({len(out)} cats)")
    print("Owner BCS:", out["owner_bcs"].value_counts().sort_index().to_dict(), "| overweight (BCS 4-5):", int(out["owner_overweight"].sum()))
    print("Brands:", out["brand"].value_counts(dropna=False).to_dict())
    print("Flagged answers:", int((out["check"] != "").sum()))


if __name__ == "__main__":
    main()
