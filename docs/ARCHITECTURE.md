# PetFit architecture

![Architecture](architecture.png)

## Overview
PetFit has two separate parts. The **offline part** (notebooks) cleans the data, trains six models and saves the best one.
The **online part** (one Docker container) loads that model and answers requests from the website. They share only
the saved model `models/best_rf_xgb.joblib` and the tables in `data/processed/`.

| Layer | What it does | Where in the repo |
|---|---|---|
| Data | Training survey, Kazakhstan food database, our validation questionnaire | `data/raw/` |
| ML | Cleaning, shared split, training, SHAP, validation; runs logged in MLflow | `notebooks/`, `models/`, `mlruns.db` |
| Serving | FastAPI: risk, explanation, portion, feeder simulation; also serves the built website | `app/*.py`, `Dockerfile` |
| Client | React website, installable on a phone (PWA); Streamlit version for comparison | `app/web/`, `app/streamlit_app.py` |
| Device | Smart feeder, **simulated**: built into the API or run as a separate program; a physical one is planned | `app/feeder.py`, `app/feeder_sim.py` |

## Data flow: input, processing, model, output
![Data flow](data_flow.png)

1. **Input.** The owner answers 14 questions. Weight is asked too, but it is used only for the portion:
   giving it to the model would be target leakage.
2. **Processing.** `TrainedModel.to_row` maps the answers to the survey columns and adds three food features for the diet type
   (kcal per 100 g, carb share, dry share). Columns the website does not ask about are filled by the saved pipeline
   with the training median or the most frequent answer.
3. **Model.** Random Forest returns a score from 0 to 1. SHAP values are summed per question, so the owner sees
   reasons in terms of their own answers.
4. **Output.** Score, risk level, "at risk" flag and the list of reasons, as JSON.

## From prediction to decision
| Score | Level | Overweight cats in this level (test set) | What the owner gets |
|---|---|---|---|
| below 38% | Low | 13% | Normal portion for the cat's age and neutering status |
| 38 to 55% | Medium | 23% | Marked "at risk": portion at resting energy, advice, more play |
| from 55% | High | 43% | The same, with the most play sessions suggested |

38% is the threshold that gave recall of at least 0.80 on the training folds. A missed at-risk cat is considered worse
than a false alarm, because the advice (measured portions, more play) is mild. The score is not a diagnosis.

**Portion.** Resting energy is `70 × weight^0.75` kcal. It is multiplied by a factor and divided by the kcal of the chosen product.
The factor is 2.5 for kittens under 1 year, 1.0 at risk, 1.1 from 11 years, 1.2 neutered, 1.4 not neutered; the first one
that applies is used. The amount should be agreed with a vet.

## One session, step by step
```mermaid
sequenceDiagram
    actor Owner
    participant Web as Website
    participant API as FastAPI
    participant Model as Model + SHAP
    Owner->>Web: 14 answers and weight
    Web->>API: POST /api/predict (without weight)
    API->>Model: row with 101 features
    Model-->>API: score and SHAP values
    API-->>Web: score, level, reasons
    Owner->>Web: changes a habit (what-if)
    Web->>API: POST /api/predict again
    Owner->>Web: picks a food
    Web->>API: POST /api/portion (weight, food, at risk)
    API-->>Web: kcal, grams, meals
    Owner->>Web: Send to the feeder
    Web->>API: PUT /api/feeder/{id}/schedule
    Feeder->>API: GET /api/feeder/{id}/schedule
    Feeder->>API: POST /api/feeder/{id}/events (meal given, food left)
    Web->>API: GET /api/feeder/{id}
    API-->>Web: feeder status and log
```

## API
| Method and path | Purpose |
|---|---|
| `GET /api/health` | Service status and model version |
| `POST /api/predict` | Risk score, level and reasons |
| `GET /api/foods` | 36 products from the Kazakhstan database |
| `POST /api/portion` | Daily kcal, grams and meal times |
| `PUT /api/feeder/{id}/schedule`, `POST /api/feeder/{id}/command` | Website: new schedule, "feed now", "refill" |
| `GET /api/feeder/{id}` | Website: feeder status and log |
| `GET /api/feeder/{id}/schedule`, `POST /api/feeder/{id}/events` | Device: takes the schedule, sends its state and events |

Interactive documentation: `/docs` on the running server.

## Main design choices
- **Random Forest in the app.** It ties with CatBoost by CV PR-AUC (0.497 each) and varies less across folds (± 0.038 vs ± 0.063).
- **Preprocessing inside the saved pipeline.** The API uses the same imputation and encoding as training.
- **One container.** API, model and website start with one command and share one address.
- **Model from a file or from the registry.** The default is the file. With `PETFIT_MODEL_URI=models:/petfit-risk@champion`
  the API loads the version marked "champion" in MLflow.

## In production
**Works today**
- `docker-compose.yml` starts the system locally; `render.yaml` describes a public HTTPS deployment on Render.
- The container has a health check on `/api/health`.
- The API does not write questionnaire answers to disk or to a database.

**Needed for real users (not built)**
1. **Database** for feeder schedules. They are now kept in memory (separately for every browser) and lost after a restart.
2. **Accounts and a device key**, so that a feeder receives only its owner's schedule.
3. **Physical feeder.** The protocol works with the simulated device: it downloads the schedule, keeps a local copy in case of
   no internet and reports each meal. A real device has to be built or connected to it.
4. **Monitoring.** With the owner's consent, store anonymous answers and scores, and compare them with the training data.
5. **Retraining.** Collect Kazakhstan answers with a vet's BCS, rerun notebooks 03 to 08, register the new version, and move
   the "champion" alias only if CV PR-AUC and recall do not get worse. Rolling back means moving the alias back.
