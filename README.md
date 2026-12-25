# PetFit: Cat Obesity Risk Prediction with a Smart Feeder

PetFit predicts whether a cat is at risk of obesity based on its owner's answers
about diet, lifestyle and care. The app explains the main risk factors, gives
feeding advice and calculates a daily food portion using real cat food sold in
Kazakhstan. The portion is sent to a simulated smart feeder.

## Problem
About 1 in 4 cats in our dataset is overweight (owner-rated BCS 4–5: 336 of 1,390 cats).
Owners often do not notice the problem early. PetFit helps detect the risk
and turns the prediction into practical feeding decisions.

## Data
| Source | Description |
|---|---|
| `data/raw/data_github.csv` | Survey of 1,390 cats, 116 questions (Australia): training data https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0234190|
| `data/raw/kz_cat_food_products.csv` | 36 cat foods sold in Kazakhstan, 10 brands: kcal, protein, fat, carbs per 100 g |
| `data/raw/kz_owner_survey_raw.xlsx` | Our own questionnaire: 77 cat owners in Kazakhstan (external validation) |

After removing 46 abandoned questionnaires, 1,344 cats are used for modelling (1,075 train, 269 test).
Processed versions are in `data/processed/` (made by notebooks 01-03 and `scripts/prepare_kz_survey.py`).

## Method
1. Cleaning, encoding and scaling; BCS columns are hidden from the model
2. Target: owner BCS 4–5 = "at risk"; stratified 80/20 train/test split
3. Two feature sets: **A**, survey only; **B**, survey + food features (kcal/100 g, carb share, dry share)
4. Models: Logistic Regression, Random Forest, XGBoost, SVM, MLP, CatBoost
   (shared 5-fold CV, GridSearch by PR-AUC, class weights; SMOTE inside the folds is compared for SVM and MLP)
5. The model is chosen by CV PR-AUC, then the threshold is set so that recall on at-risk cats is at least 0.80
   on the training folds; ROC-AUC, PR-AUC and F1 are also reported
6. SHAP explains which habits push a cat toward "at risk"
7. External validation on the Kazakhstan survey

## Results
Models are ranked by CV PR-AUC; test metrics are computed once at the end.

| Model | Set | CV PR-AUC | Test recall | Test ROC-AUC | Test PR-AUC | Test F1 |
|---|---|---|---|---|---|---|
| CatBoost | B | 0.497 ± 0.063 | 0.88 | 0.70 | 0.41 | 0.47 |
| **Random Forest** (website) | B | 0.497 ± 0.038 | 0.82 | 0.69 | 0.40 | 0.44 |
| XGBoost | B | 0.479 ± 0.054 | 0.82 | 0.69 | 0.42 | 0.43 |
| Logistic Regression | B | 0.444 ± 0.053 | 0.77 | 0.65 | 0.37 | 0.44 |
| SVM | B | 0.432 ± 0.058 | 0.77 | 0.66 | 0.38 | 0.43 |
| MLP | A | 0.415 ± 0.045 | 0.79 | 0.62 | 0.33 | 0.40 |
| *Baseline: every cat "at risk"* | - | 0.24 | 1.00 | 0.50 | 0.24 | 0.39 |

The baseline has recall 1.00 only because it flags every cat, so PR-AUC is the main metric: all six models are clearly above 0.24.
The gain in F1 is smaller (0.44 vs 0.39 for the website model). CatBoost and Random Forest are tied by CV; the website uses Random Forest
because its CV score varies less across folds. Full table: `docs/results_all_models.csv`.

**Are 14 questions enough?** The table above uses all 101 survey features, but the website asks only 14 questions and fills
the other columns with typical values. We checked the same Random Forest with only the website answers:

| Input | CV PR-AUC | Test recall | Test precision | Test ROC-AUC | Test PR-AUC |
|---|---|---|---|---|---|
| All 101 features | 0.50 | 0.82 | 0.30 | 0.69 | 0.40 |
| Website questions only | 0.46 | 0.77 | 0.30 | 0.69 | 0.42 |

Test ROC-AUC does not change, so the short questionnaire keeps most of the quality. The cost is a lower CV PR-AUC and
recall just below our 0.80 goal. Reproduce: `python scripts/check_website_inputs.py`.

**Does food matter?** (notebook 09) At-risk share: dry food 28.6%, mixed 22.7%, wet 17.9% (chi-square p < 0.001).
Dry vs wet food: odds ratio 1.90 (95% CI 1.40-2.60), adjusted for age and sex.

**External validation** (notebook 08, 77 owners in Kazakhstan, 9 overweight cats): the share of overweight cats
grows with the model's risk level (8% low, 12% medium, 17% high); recall 0.78, precision 0.14, ROC-AUC 0.62. A pilot check only: with 9 overweight cats these numbers are very uncertain.

## Website features
- **Trained model in the API.** `app/model.py` loads `models/best_rf_xgb.joblib` (Random Forest, set B),
  maps the 14 questionnaire answers to the survey columns and explains each prediction with SHAP.
  Survey columns that the questionnaire does not ask are filled by the pipeline (median / most frequent answer).
- **Risk levels.** Low (score below 38%), Medium (38-55%), High (from 55%). On the test set the share of really
  overweight cats is 13%, 23% and 43% in these levels.
- **What-if mode.** The owner switches habit changes on and off, and the model recalculates the risk live.
- **7-day plan.** Advice cards for the answers that raise the risk; chosen habits become a daily checklist
  (saved in the browser).
- **Care schedule.** Play sessions, harness walks and a weekly weigh-in, suggested by the risk level and editable;
  exported as an `.ics` file for the phone calendar with reminders 10 minutes before.
- **Animated cat.** An SVG cat reacts to the answers in the questionnaire, stands on the scales while the model
  is running and gets slimmer in the what-if mode.
- **RU / KZ / EN switch** in the header, plus the cat's name and fur colour (used only by the website, not by the model).
- **Smart feeder (simulation).** Gives meals by the owner's local time, tracks the food in the hopper, warns when it is
  low and never gives more than the daily norm: "give the next meal now" moves a meal, it does not add one.
- **Mobile app (PWA).** The website installs on a phone from the browser and opens full screen with its own icon.
  On phones the result page has a tab bar, and the Back button moves between questionnaire steps.
  The app opens without internet; predictions need the server, because the model runs there.

## Architecture
![Architecture](docs/architecture.png)

Notebooks train the model offline. One Docker container serves the saved model, the portion calculator, the
simulated feeder and the website. The feeder can also run as a separate program; a physical device is planned.

How one request becomes a decision:

![Data flow](docs/data_flow.png)

Components, API, risk levels and the production plan are described in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Project structure
```
data/raw/        original datasets (never edited by hand)
data/processed/  cleaned data, train/test split, converted KZ survey
notebooks/       analysis, run in order (see below)
scripts/         prepare_kz_survey.py: converts the Google Forms export
                 register_model.py: adds the website model to the MLflow registry
                 check_website_inputs.py: model quality on the 14 website questions
models/          saved models (.joblib)
docs/            architecture, result tables (results_*.csv), screenshots
figures/         all plots, numbered in notebook order
app/             API (FastAPI), website (React), Streamlit version, feeder simulation (feeder.py, feeder_sim.py)
tests/           feeder tests
```

| Notebook | What it does |
|---|---|
| 01_eda_survey | Survey cleaning, target, leakage check |
| 02_food_db | Kazakhstan food database, kcal and nutrient shares |
| 03_split | Train/test split and shared CV folds |
| 04_rf_xgboost | Random Forest and XGBoost, SHAP |
| 05_logreg | Logistic Regression |
| 06_svm_mlp | SVM and MLP, class weights vs SMOTE |
| 07_catboost | CatBoost, comparison of all models |
| 08_validation_kz | External validation on our Kazakhstan survey |
| 09_food_effect | Chi-square and logistic regression: does dry food raise the risk? |

## How to run
Needs Python 3.11 or newer (tested on 3.13) and Node.js 20+ for the website.
```bash
git clone https://github.com/nyashkaaaa/petfit-risk-ml
cd petfit-risk-ml
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# 1. Reproduce the analysis: run notebooks 01 to 09 in order (from the notebooks/ folder)
#    If Jupyter asks for a kernel, choose Python 3 from the environment above
#    The Kazakhstan survey is converted with: python scripts/prepare_kz_survey.py

# 2. Build the website once
cd app/web && npm install && npm run build && cd ../..

# 3. Start the API; it also serves the website
uvicorn app.api:app --reload
```
`scikit-learn` is fixed at 1.9.0 because the saved models do not open in 1.10, and `mlflow` at 3.19.0 because older versions
cannot open `mlruns.db`. To only see the website,
skip step 1: the trained models are already in `models/`.

Open http://localhost:8000 in your browser. API docs: http://localhost:8000/docs.

### Run with Docker
The serving layer (API + model + website) runs in one container; nothing else needs to be installed.
```bash
docker compose up --build        # first build takes a few minutes
```
Open http://localhost:8000. Stop with Ctrl+C, remove with `docker compose down`.
The image contains `app/`, the built website, `models/best_rf_xgb.joblib` and `data/processed/`
(see `Dockerfile`; API dependencies in `requirements-api.txt`).

### Mobile app on a phone
Installing needs a public HTTPS address (`localhost` works only on the same computer).
1. render.com → New → Blueprint → choose this repository (`render.yaml` describes the service).
2. Open the given address on the phone.
3. Android (Chrome): menu ⋮ → Install app. iPhone (Safari): Share → Add to Home Screen.

A free Render service sleeps after 15 minutes without visitors, so open it a few minutes before a demo.

### MLflow: experiment tracking and model registry
- Notebooks 04-07 log every model run (parameters and CV/test metrics) to `mlruns.db` in the repo root.
  The file is committed, so anyone can open all runs without retraining:
  ```bash
  mlflow ui --backend-store-uri sqlite:///mlruns.db      # http://localhost:5000
  ```
- `python scripts/register_model.py` registers the website model as **petfit-risk** in the MLflow model
  registry and points the alias **champion** to the new version (threshold and features are stored as tags).
  Registry model files go to `mlartifacts/` (not in git), so run the script on the laptop that shows the demo.
- The API can serve the registry version instead of the file:
  `PETFIT_MODEL_URI=models:/petfit-risk@champion uvicorn app.api:app` (PowerShell: `$env:PETFIT_MODEL_URI="models:/petfit-risk@champion"`).
  The Docker image uses the file `models/best_rf_xgb.joblib`, the same model as the champion version.

### Smart feeder as a separate device
The website has a built-in simulated feeder. To show a real device exchange, run the feeder as its own program;
the page shows the exact command with your feeder id (Portion → Connect a separate device):
```bash
python -m app.feeder_sim --id abc123                 # add --speed 3600 for one hour per second, --hopper 100 for low food
```
| Request | Who | What |
|---|---|---|
| `GET /api/feeder/{id}/schedule` | device, every 2 s | takes the schedule and commands |
| `POST /api/feeder/{id}/events` | device, every 2 s | sends its state and events (meal given, low food, empty) |
| `PUT /api/feeder/{id}/schedule`, `POST /api/feeder/{id}/command` | website | new schedule, "feed now", "refill" |
| `GET /api/feeder/{id}` | website, every 3 s | status shown on the page |

Without a connection the feeder keeps the saved schedule and delivers the events later. Tests: `python -m unittest discover tests`.

A Streamlit version of the same site uses the same API (for comparison):
`streamlit run app/streamlit_app.py`, then open http://localhost:8501.

To work on the website with hot reload, keep the API running and start `npm run dev` in `app/web`
(http://localhost:5173, requests to `/api` are proxied to port 8000).

The API loads `models/best_rf_xgb.joblib` (Random Forest, set B); the page footer shows which model answered.

## Screenshots
| Start page | Questionnaire with the cat | Result |
|---|---|---|
| ![Start](docs/screenshots/1_intro.png) | ![Survey](docs/screenshots/2_survey_cat.png) | ![Result](docs/screenshots/3_result.png) |

| What-if mode | Portion, lower-carb foods and the feeder |
|---|---|
| ![What-if](docs/screenshots/4_what_if.png) | ![Portion](docs/screenshots/5_portion_food_swap.png) |

## Limitations
- The training data comes from Australia; Kazakhstan data is used only for validation (77 owners, 9 overweight cats)
- The survey codebook is not public: answer codes were inferred from the data (see `app/model.py`)
- Our questionnaire differs from the training survey in a few questions (see `scripts/prepare_kz_survey.py`)
- The website asks 14 questions and fills the other survey columns with typical values; recall on the test set is then 0.77 instead of 0.82
- The risk score is not a probability: the average score is 44%, while 24% of cats are at risk (a side effect of class weights)
- The target is the owner's BCS, not a vet's. For the 834 cats that also have a vet rating, the two agree in 91.6% of cases (kappa 0.79)
- Precision is about 0.30: roughly 7 of 10 cats marked "at risk" are not overweight. The app is a screening tool, not a diagnosis
- The survey shows associations, not causes: the what-if mode shows how the model's score changes, not a guaranteed effect
- Portion sizes are approximate and should be agreed with a vet
- The feeder is a simulation, not a physical device; it is for dry food only, and the state of the built-in
  feeder is kept in memory (after a server restart the schedule has to be sent again)

## Team
### Dzhadrinova Diana
- Created the GitHub repository and the project structure
- Survey analysis and cleaning (notebook 01): missing values, typos, abandoned questionnaires, target definition,
  owner vs vet BCS agreement and the target leakage check
- Kazakhstan food database (notebook 02): 36 products, kcal and nutrient shares, food features for set B
- Stratified 80/20 train/test split by `at_risk` and diet type, with shared CV folds used by all six models (notebook 03)
- Random Forest and XGBoost (notebook 04): preprocessing pipeline, GridSearch by PR-AUC on feature sets A and B,
  decision threshold for recall of at least 0.80, bootstrap 95% confidence intervals
- SHAP explanation of the best model; this Random Forest is the model used on the website
- Mobile version (PWA): installable app with its own icon, offline start, phone tab bar, Back button support
- Render configuration for public HTTPS deployment
- System architecture: both diagrams, API and data flow description, production plan (`docs/ARCHITECTURE.md`)
- Report and presentation

### Mamedova Mariya
- SVM and MLP models (notebook 06) and the comparison chart of all six models
- Conversion of the Kazakhstan questionnaire to the model format and external validation (notebook 08)
- Analysis of how food type affects obesity risk (notebook 09)
- MLflow tracking for all models, registration of the final model, Docker packaging
- Connected the trained Random Forest to the website; added risk levels and the what-if mode
- 7-day plan, care schedule with calendar reminders, lower-carb food suggestions from the Kazakhstan database
- Animated cat, RU / EN / KZ languages, cat name and fur colour
- Code review and fixes, README updates

### Makhanbetzhan Zhandos
- FastAPI backend: risk, portion, food list and feeder
- React website: start page, 4-step questionnaire, result page with the risk scale, factor chart and advice
- Daily portion in grams for the 36 Kazakhstan foods
- Streamlit version on the same API
- Design of both versions in one palette, adapted to phone screens
- Logistic Regression (notebook 05) and CatBoost (notebook 07), with confusion matrices, coefficients and SHAP

Machine Learning: final project, KBTU, fall 2026
