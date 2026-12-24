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
    time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    grams: float = Field(ge=0, le=2000)


class Portion(BaseModel):
    food_id: str
    kcal_per_100g: float
    kcal_per_day: float
    grams_per_day: float
    factor: float
    factor_note: str
    meals: list[Meal]


class FeederSchedule(BaseModel):
    """Schedule sent by the website to a feeder."""

    food_id: str
    meals: list[Meal] = Field(min_length=1, max_length=6)
    utc_offset_min: int = Field(ge=-720, le=840, default=300, description="owner's time zone; 300 = Kazakhstan")


class SavedSchedule(FeederSchedule):
    version: str = Field(max_length=40)
    food: str = Field(max_length=200)


class FeederCommand(BaseModel):
    type: Literal["feed_now", "refill"]


class FeederEvent(BaseModel):
    uid: str = Field(max_length=40)
    type: Literal["schedule", "dispensed", "refill", "low", "empty", "limit"]
    at: str = Field(max_length=25)  # owner's local time, ISO
    grams: float | None = None
    count: int | None = None


class NextMeal(BaseModel):
    at: str = Field(max_length=25)
    grams: float


class FeederReport(BaseModel):
    """State and new events sent by a device."""

    hopper_g: float = Field(ge=0)
    capacity_g: float = Field(gt=0)
    given_today_g: float = Field(ge=0)
    next_meal: NextMeal | None = None
    low: bool = False
    schedule: SavedSchedule | None = None  # the one the device is working by
    done_commands: list[str] = Field(default=[], max_length=50)
    events: list[FeederEvent] = Field(default=[], max_length=30)
