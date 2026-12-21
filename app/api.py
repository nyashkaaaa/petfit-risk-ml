"""PetFit API.

Run:  uvicorn app.api:app --reload
Docs: http://localhost:8000/docs
If app/web/dist exists (npm run build), the website is served from the same address.
"""
from __future__ import annotations

from datetime import datetime
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .model import get_model
from .nutrition import calc_portion, get_food, load_foods
from .schemas import CatSurvey, FeederCommand, Portion, PortionRequest, Prediction

app = FastAPI(title="PetFit API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["*"], allow_headers=["*"])

# Simulated smart feeder: the schedule lives in memory, there is no real device.
feeder_state: dict = {"schedule": None, "log": []}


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


@app.post("/api/feeder")
def feeder_send(cmd: FeederCommand):
    food = get_food(cmd.food_id)
    if food is None:
        raise HTTPException(404, f"Unknown food_id {cmd.food_id}")
    now = datetime.now().strftime("%H:%M:%S")
    feeder_state["schedule"] = {"food": f'{food["brand"]} · {food["product"]}',
                                "meals": [m.model_dump() for m in cmd.meals],
                                "total_g": round(sum(m.grams for m in cmd.meals), 1)}
    feeder_state["log"].insert(0, f"{now} расписание получено: {len(cmd.meals)} кормлений")
    feeder_state["log"] = feeder_state["log"][:20]
    return {"status": "accepted", "device": "PetFit Feeder (симуляция)", **feeder_state}


@app.get("/api/feeder")
def feeder_get():
    return feeder_state


DIST = Path(__file__).resolve().parent / "web" / "dist"
if DIST.exists():
    app.mount("/", StaticFiles(directory=DIST, html=True), name="web")
