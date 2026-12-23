"""Risk model used by the API.

Until the trained model from notebooks/02_models.ipynb is saved to models/, the API runs a
transparent placeholder: a hand-set logistic score whose directions follow the EDA
(notebook 01, section 6: begging, age, owner attitudes, neutering, free feeding, dry diet).
Its numbers are NOT fitted and must not be reported as results.

The trained model: `get_model()` loads models/petfit_model.joblib if it exists, otherwise
models/best_rf_xgb.joblib (Random Forest, feature set B, notebook 04). `TrainedModel` maps the
14 questionnaire answers to the survey columns, runs the saved pipeline and explains the result
with SHAP. Survey columns the questionnaire does not ask about are left empty, so the pipeline
fills them with the training median / most frequent answer.
"""
from __future__ import annotations

import math
from pathlib import Path

from .schemas import CatSurvey, Factor, Prediction

ROOT = Path(__file__).resolve().parent.parent
MODEL_PATHS = [ROOT / "models" / "petfit_model.joblib", ROOT / "models" / "best_rf_xgb.joblib"]
FOOD_BY_DIET = ROOT / "data" / "processed" / "food_features_by_diet.csv"
TRAIN_CSV = ROOT / "data" / "processed" / "train.csv"
THRESHOLD = 0.35  # favours recall on at-risk cats; replace with the tuned threshold
BASELINE = 0.24   # share of at-risk cats in the survey (336 of 1,390)

FREQ_RU = {"never": "никогда", "rarely": "редко", "sometimes": "иногда", "often": "часто"}


def _age_bucket(age: float) -> tuple[str, float]:
    if age <= 2:
        return "до 2 лет", -0.9
    if age <= 5:
        return "3–5 лет", 0.0
    if age <= 8:
        return "6–8 лет", 0.35
    if age <= 11:
        return "9–11 лет", 0.3
    return "12+ лет", -0.3


class PlaceholderModel:
    version = "placeholder-0.1 (не обученная модель)"
    intercept = -1.35  # log-odds of a reference cat that has none of the factors below

    def _terms(self, s: CatSurvey) -> list[Factor]:
        age_label, age_w = _age_bucket(s.age_years)
        f = lambda feature, label, value, impact: Factor(  # noqa: E731
            feature=feature, label=label, value=value, impact=round(impact, 3))
        return [
            f("beg.food", "Выпрашивает еду", FREQ_RU[s.begs],
              {"never": -0.5, "rarely": -0.2, "sometimes": 0.2, "often": 0.7}[s.begs]),
            f("give.in.beg", "Владелец уступает", "да" if s.gives_in else "нет", 0.35 if s.gives_in else -0.1),
            f("age_group", "Возраст", age_label, age_w),
            f("rt.chubby", "«Пухлая кошка = счастливая»", f"{s.chubby_ok} из 5", (s.chubby_ok - 3) * 0.3),
            f("neuter.status", "Стерилизация", "да" if s.neutered else "нет", 0.5 if s.neutered else -0.2),
            f("feeding.frq", "Режим кормления",
              {"free": "миска всегда полная", "1": "1 раз в день", "2": "2 раза в день", "3+": "3+ раз в день"}[s.feeding],
              {"free": 0.45, "1": 0.1, "2": 0.0, "3+": -0.05}[s.feeding]),
            f("diet_type", "Тип корма",
              {"dry": "сухой", "wet": "влажный", "mixed": "смешанный", "other": "другое"}[s.diet_type],
              {"dry": 0.3, "wet": -0.1, "mixed": 0.15, "other": 0.0}[s.diet_type]),
            f("frq.snack", "Лакомства", FREQ_RU[s.treats],
              {"never": -0.1, "rarely": 0.0, "sometimes": 0.15, "often": 0.35}[s.treats]),
            f("frq.humanfood", "Еда со стола", FREQ_RU[s.human_food],
              {"never": -0.1, "rarely": 0.0, "sometimes": 0.15, "often": 0.3}[s.human_food]),
            f("frq.play", "Игры",
              {"daily": "каждый день", "weekly": "раз в неделю", "rarely": "редко"}[s.play],
              {"daily": -0.25, "weekly": 0.0, "rarely": 0.3}[s.play]),
            f("indoor", "Выход на улицу",
              {"indoor": "только дома", "yard": "двор", "street": "свободный выгул"}[s.outdoor],
              {"indoor": 0.3, "yard": 0.0, "street": -0.2}[s.outdoor]),
            f("sex", "Пол", "кот" if s.sex == "male" else "кошка", 0.2 if s.sex == "male" else -0.05),
            f("breed_group", "Порода", "беспородная" if s.breed == "mixed" else "породистая",
              0.05 if s.breed == "mixed" else -0.2),
        ]

    def predict(self, s: CatSurvey) -> Prediction:
        factors = self._terms(s)
        logit = self.intercept + sum(t.impact for t in factors)
        p = 1 / (1 + math.exp(-logit))
        factors.sort(key=lambda t: abs(t.impact), reverse=True)
        return Prediction(probability=round(p, 4), at_risk=p >= THRESHOLD, threshold=THRESHOLD,
                          baseline=BASELINE, factors=factors, model_version=self.version,
                          level=risk_level(p))


# Answer codes of the survey (inferred from the data in notebook 01; the source codebook is not public):
# sex 2 = male; neuter.status 2 = neutered; feeding.frq 5 = free feeding; beg.food / give.in.beg 1..4 = never..often;
# frq.play 1..4 = rarely..several times a day; indoor 4 = always inside, yard / street higher = more time outside;
# rt.* attitudes -2..2 = strongly disagree..strongly agree.
FREQ4 = {"never": 1, "rarely": 2, "sometimes": 3, "often": 4}
FREQ_FOOD = {"never": 1, "rarely": 1, "sometimes": 2, "often": 3}
CHUBBY_COLS = ["rt.chubby.happy", "rt.chubby.fine", "rt.chubby.qol", "rt.cubby.cute"]

# Which survey columns belong to which questionnaire answer (SHAP values are summed per answer).
GROUPS = {
    "beg.food": ["beg.food"],
    "give.in.beg": ["give.in.beg"],
    "age_group": ["cat.age"],
    "rt.chubby": CHUBBY_COLS,
    "neuter.status": ["neuter.status"],
    "feeding.frq": ["feeding.frq"],
    "diet_type": ["kcal_per_100g", "carb_share_me", "dry_share"],
    "frq.snack": ["frq.snack"],
    "frq.humanfood": ["frq.humanfood"],
    "frq.play": ["frq.play"],
    "indoor": ["indoor", "yard", "street"],
    "sex": ["sex"],
    "breed_group": ["breed_group", "pedigree"],
    "cat.source": ["cat.source"],
}

# Risk levels on the model score. On the test set the share of really overweight cats is
# 13% (low), 23% (medium) and 43% (high); see README.
LEVEL_MEDIUM, LEVEL_HIGH = 0.38, 0.55


def risk_level(p: float) -> str:
    return "high" if p >= LEVEL_HIGH else "medium" if p >= LEVEL_MEDIUM else "low"


class TrainedModel:
    """Saved sklearn pipeline (preprocessing + classifier) with a SHAP explanation per prediction."""

    def __init__(self, path: Path | None = None, bundle: dict | None = None):
        import csv

        import joblib
        import numpy as np
        import pandas as pd

        self.np, self.pd = np, pd
        self.bundle = bundle if bundle is not None else joblib.load(path)
        self.pipe = self.bundle["pipeline"]
        self.features: list[str] = self.bundle["features"]
        self.threshold = float(self.bundle.get("threshold", 0.5))
        self.version = f'{self.bundle.get("model", "model")} (set {self.bundle.get("feature_set", "?")})'
        with FOOD_BY_DIET.open(encoding="utf-8") as f:
            self.food = {r["diet_type"]: r for r in csv.DictReader(f)}

        # Average model score over the training cats: the "average cat" mark on the gauge.
        # Balanced class weights shift scores up, so this is higher than the 24% share of at-risk cats.
        try:
            train = pd.read_csv(TRAIN_CSV)
            for c in ("kcal_per_100g", "carb_share_me", "dry_share"):
                train[c] = train["diet_type"].map(lambda d: float(self.food[d][c]) if d in self.food else np.nan)
            self.baseline = float(self.pipe.predict_proba(train[self.features])[:, 1].mean())
        except Exception:
            self.baseline = 0.44

        self.explainer = None
        try:
            import shap

            pre = self.pipe.named_steps["pre"]
            self.explainer = shap.TreeExplainer(self.pipe.steps[-1][1])
            names = list(pre.get_feature_names_out())
            cat_cols = sorted([c for c in self.features if self._is_cat(c, pre)], key=len, reverse=True)
            self.col_of = []
            for n in names:
                kind, rest = n.split("__", 1)
                if kind == "num":
                    self.col_of.append(rest)
                else:
                    self.col_of.append(next(c for c in cat_cols if rest.startswith(c + "_")))
        except Exception:
            self.explainer = None

    @staticmethod
    def _is_cat(col: str, pre) -> bool:
        for name, _, cols in pre.transformers_:
            if name == "cat" and col in cols:
                return True
        return False

    def to_row(self, s: CatSurvey):
        np = self.np
        r = {c: np.nan for c in self.features}
        r["cat.age"] = s.age_years
        r["sex"] = 2.0 if s.sex == "male" else 1.0
        r["neuter.status"] = 2.0 if s.neutered else 1.0
        r["breed_group"] = "Mixed" if s.breed == "mixed" else "Other"
        r["pedigree"] = 1.0 if s.breed == "mixed" else 2.0
        r["cat.source"] = {"friends": "friend"}.get(s.source, s.source)
        r["indoor"], r["yard"], r["street"] = {"indoor": (4, 1, 1), "yard": (3, 3, 1), "street": (3, 3, 3)}[s.outdoor]
        r["feeding.frq"] = {"1": 1, "2": 2, "3+": 3, "free": 5}[s.feeding]
        r["frq.snack"] = FREQ_FOOD[s.treats]
        r["frq.humanfood"] = FREQ_FOOD[s.human_food]
        r["beg.food"] = FREQ4[s.begs]
        r["give.in.beg"] = 3.0 if s.gives_in else 1.0
        r["frq.play"] = {"daily": 3, "weekly": 2, "rarely": 1}[s.play]
        for c in CHUBBY_COLS:
            r[c] = s.chubby_ok - 3
        food = self.food.get(s.diet_type)
        for c in ("kcal_per_100g", "carb_share_me", "dry_share"):
            if c in r:
                r[c] = float(food[c]) if food else np.nan
        return self.pd.DataFrame([r])[self.features]

    def predict(self, s: CatSurvey) -> Prediction:
        X = self.to_row(s)
        p = float(self.pipe.predict_proba(X)[0, 1])

        # Russian label / value of each answer come from the placeholder (the Streamlit page shows them);
        # the impact is replaced with the SHAP contribution of the real model (in probability units).
        factors = {f.feature: f for f in PlaceholderModel()._terms(s)}
        if self.explainer is not None:
            Xt = self.pipe.named_steps["pre"].transform(X)
            Xt = Xt.toarray() if hasattr(Xt, "toarray") else Xt
            sv = self.explainer.shap_values(Xt)
            sv = sv[1] if isinstance(sv, list) else (sv[..., 1] if sv.ndim == 3 else sv)
            by_col: dict[str, float] = {}
            for col, v in zip(self.col_of, sv[0]):
                by_col[col] = by_col.get(col, 0.0) + float(v)
            for key, cols in GROUPS.items():
                if key in factors:
                    factors[key].impact = round(sum(by_col.get(c, 0.0) for c in cols), 4)
        out = sorted(factors.values(), key=lambda t: abs(t.impact), reverse=True)
        return Prediction(probability=round(p, 4), at_risk=p >= self.threshold, threshold=self.threshold,
                          baseline=round(self.baseline, 4), factors=out, model_version=self.version,
                          level=risk_level(p))


def load_from_registry(uri: str) -> dict:
    """Load the model from the MLflow model registry, e.g. PETFIT_MODEL_URI=models:/petfit-risk@champion.

    Features and threshold are stored as tags of the model version by scripts/register_model.py.
    """
    import json
    import os

    import mlflow
    from mlflow import MlflowClient

    mlflow.set_tracking_uri(os.environ.get("MLFLOW_TRACKING_URI", f"sqlite:///{ROOT / 'mlruns.db'}"))
    name, alias = uri.removeprefix("models:/").split("@")
    mv = MlflowClient().get_model_version_by_alias(name, alias)
    return {
        "pipeline": mlflow.sklearn.load_model(uri),
        "features": json.loads(mv.tags["features"]),
        "threshold": float(mv.tags["threshold"]),
        "model": f'{mv.tags.get("model", name)}',
        "feature_set": f'{mv.tags.get("feature_set", "?")}, registry v{mv.version}',
    }


_model = None


def get_model():
    """The model the API serves.

    1. If PETFIT_MODEL_URI is set, the model comes from the MLflow registry (see scripts/register_model.py).
    2. Otherwise the saved file models/best_rf_xgb.joblib is used (this is what the Docker image does).
    3. Without any model file, a placeholder score is used.
    """
    global _model
    if _model is None:
        import os

        uri = os.environ.get("PETFIT_MODEL_URI")
        if uri:
            _model = TrainedModel(bundle=load_from_registry(uri))
        else:
            path = next((p for p in MODEL_PATHS if p.exists()), None)
            _model = TrainedModel(path) if path else PlaceholderModel()
    return _model
