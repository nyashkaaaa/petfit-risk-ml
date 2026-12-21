"""Risk model used by the API.

Until the trained model from notebooks/02_models.ipynb is saved to models/, the API runs a
transparent placeholder: a hand-set logistic score whose directions follow the EDA
(notebook 01, section 6: begging, age, owner attitudes, neutering, free feeding, dry diet).
Its numbers are NOT fitted and must not be reported as results.

To plug in the real model, implement `TrainedModel.predict` (pipeline + SHAP) and save it as
models/petfit_model.joblib; `get_model()` picks it up automatically.
"""
from __future__ import annotations

import math
from pathlib import Path

from .schemas import CatSurvey, Factor, Prediction

MODEL_PATH = Path(__file__).resolve().parent.parent / "models" / "petfit_model.joblib"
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
            f("rt.chubby", "«Пухлая кошка — счастливая»", f"{s.chubby_ok} из 5", (s.chubby_ok - 3) * 0.3),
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
                          baseline=BASELINE, factors=factors, model_version=self.version)


class TrainedModel:
    """Adapter for the saved sklearn/XGBoost pipeline. Fill in once models/ has the file."""

    version = "trained"

    def __init__(self, path: Path):
        import joblib
        self.bundle = joblib.load(path)

    def predict(self, s: CatSurvey) -> Prediction:  # pragma: no cover - waits for the trained model
        raise NotImplementedError("Map CatSurvey to the survey columns, run the pipeline and SHAP here.")


_model = None


def get_model():
    global _model
    if _model is None:
        _model = TrainedModel(MODEL_PATH) if MODEL_PATH.exists() else PlaceholderModel()
    return _model
