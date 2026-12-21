"""Request and response models shared by the API and the website."""
from typing import Literal

from pydantic import BaseModel, Field

Freq = Literal["never", "rarely", "sometimes", "often"]


class CatSurvey(BaseModel):
    """Owner answers. Body weight is NOT part of it: the model must not see it (leakage)."""

    age_years: float = Field(ge=0, le=30)
    sex: Literal["male", "female"]
    neutered: bool
    breed: Literal["mixed", "purebred"]
    source: Literal["shelter", "breeder", "friends", "street", "petshop", "other"]
    outdoor: Literal["indoor", "yard", "street"]
    diet_type: Literal["dry", "wet", "mixed", "other"]
    feeding: Literal["free", "1", "2", "3+"]
    treats: Freq
    human_food: Freq
    begs: Freq
    gives_in: bool
    play: Literal["daily", "weekly", "rarely"]
    chubby_ok: int = Field(ge=1, le=5, description="1 = strongly disagree, 5 = strongly agree")


class Factor(BaseModel):
    feature: str
    label: str
    value: str
    impact: float  # contribution to the log-odds; > 0 pushes toward "at risk"


class Prediction(BaseModel):
    probability: float
    at_risk: bool
    threshold: float
    baseline: float
    factors: list[Factor]
    model_version: str
    level: Literal["low", "medium", "high"] = "low"  # risk level for the advice on the result page


class PortionRequest(BaseModel):
    weight_kg: float = Field(gt=0.3, le=15)
    age_years: float = Field(ge=0, le=30)
    neutered: bool
    at_risk: bool
    food_id: str
    meals: int = Field(ge=1, le=6, default=3)


class Meal(BaseModel):
    time: str
    grams: float


class Portion(BaseModel):
    food_id: str
    kcal_per_100g: float
    kcal_per_day: float
    grams_per_day: float
    factor: float
    factor_note: str
    meals: list[Meal]


class FeederCommand(BaseModel):
    food_id: str
    meals: list[Meal]
