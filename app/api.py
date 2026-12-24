"""PetFit API.

Run:  uvicorn app.api:app --reload
Docs: http://localhost:8000/docs
If app/web/dist exists (npm run build), the website is served from the same address.
"""
from __future__ import annotations

from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, HTTPException
from fastapi import Path as PathParam
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .feeder import FeederHub
from .model import get_model
from .nutrition import calc_portion, get_food, load_foods
from .schemas import CatSurvey, FeederCommand, FeederReport, FeederSchedule, Portion, PortionRequest, Prediction

app = FastAPI(title="PetFit API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["*"], allow_headers=["*"])

# Simulated smart feeders (app/feeder.py): state lives in memory, every browser has its own feeder id.
feeders = FeederHub()
FeederId = Annotated[str, PathParam(pattern=r"^[a-z0-9-]{4,32}$")]


@app.get("/api/health")
def health():
    return {"status": "ok", "model": get_model().version}


@app.get("/api/foods")
def foods():
    return load_foods()


@app.post("/api/predict", response_model=Prediction)
def predict(survey: CatSurvey):
    return get_model().predict(survey)


@app.post("/api/portion", response_model=Portion)
def portion(req: PortionRequest):
    try:
        return calc_portion(req)
    except KeyError:
        raise HTTPException(404, f"Unknown food_id {req.food_id}")


# --- feeder: used by the website ---
@app.get("/api/feeder/{feeder_id}")
def feeder_status(feeder_id: FeederId):
    return feeders.status(feeder_id)


@app.put("/api/feeder/{feeder_id}/schedule")
def feeder_set_schedule(feeder_id: FeederId, body: FeederSchedule):
    food = get_food(body.food_id)
    if food is None:
        raise HTTPException(404, f"Unknown food_id {body.food_id}")
    if food["form"] != "dry":
        raise HTTPException(422, "The feeder has a hopper and works only with dry food")
    return feeders.set_schedule(feeder_id, {**body.model_dump(), "food": f'{food["brand"]} · {food["product"]}'})


@app.post("/api/feeder/{feeder_id}/command")
def feeder_command(feeder_id: FeederId, body: FeederCommand):
    return feeders.command(feeder_id, body.type)


# --- feeder: used by a separate device (app/feeder_sim.py) ---
@app.get("/api/feeder/{feeder_id}/schedule")
def feeder_get_schedule(feeder_id: FeederId):
    return feeders.desired(feeder_id)


@app.post("/api/feeder/{feeder_id}/events")
def feeder_events(feeder_id: FeederId, body: FeederReport):
    feeders.accept(feeder_id, body.model_dump())
    return {"status": "ok"}


DIST = Path(__file__).resolve().parent / "web" / "dist"
if DIST.exists():
    app.mount("/", StaticFiles(directory=DIST, html=True), name="web")
