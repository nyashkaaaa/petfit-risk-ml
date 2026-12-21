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
| `data/data_github.csv` | Survey of 1,390 cats, 116 questions (Australia) |
| `data/kz_cat_food.csv` | 36 cat foods sold in Kazakhstan, 10 brands: kcal, protein, fat, carbs per 100 g |
| `data/validation_kz.csv` | External validation survey of cat owners in Kazakhstan |

## Method
1. Cleaning, encoding and scaling; BCS columns are hidden from the model
2. Target: owner BCS 4–5 = "at risk"; stratified 80/20 train/test split
3. Two feature sets: **A**, survey only; **B**, survey + food features (kcal/100 g, carb share, dry share)
4. Models: Logistic Regression, Random Forest, XGBoost, SVM
   (5-fold CV, GridSearch, class weights / SMOTE)
5. Main metric: recall on at-risk cats, plus ROC-AUC, PR-AUC, F1
6. SHAP explains which habits push a cat toward "at risk"
7. External validation on the Kazakhstan survey

## Results
| Model | Set | Recall | ROC-AUC | PR-AUC | F1 |
|---|---|---|---|---|---|
| [best model] | [A/B] | [ ] | [ ] | [ ] | [ ] |

Full comparison: `notebooks/02_models.ipynb`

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
- **RU / EN switch** in the header.

## Architecture
![Architecture](docs/architecture.png)

Owner questionnaire (React + Motion) → FastAPI `POST /predict` → model + SHAP →
daily portion from the food's kcal → result page → simulated smart feeder

## Project structure
```
data/        datasets
notebooks/   cleaning, modelling, SHAP and validation
models/      saved best model
app/         API, website, feeder simulation
docs/        architecture diagram and figures
```

## How to run
```bash
git clone [repo link]
cd petfit
pip install -r requirements.txt

# 1. Reproduce the analysis: run notebooks 01 → 02 → 03 in order

# 2. Build the website once (needs Node.js 20+)
cd app/web && npm install && npm run build && cd ../..

# 3. Start the API; it also serves the website
uvicorn app.api:app --reload
```
Open http://localhost:8000 in your browser. API docs: http://localhost:8000/docs.

A Streamlit version of the same site uses the same API (for comparison):
`streamlit run app/streamlit_app.py`, then open http://localhost:8501.

To work on the website with hot reload, keep the API running and start `npm run dev` in `app/web`
(http://localhost:5173, requests to `/api` are proxied to port 8000).

Until `models/petfit_model.joblib` exists, the API uses a placeholder risk score (`app/model.py`)
whose numbers are not fitted; the page shows which model answered.

## Screenshots


## Limitations
- The training data comes from Australia; Kazakhstan data is used only for validation
- BCS is rated by owners, not by vets
- Portion sizes are approximate and should be agreed with a vet
- The feeder is a simulation, not a physical device

## Team
| Member | Role |
|---|---|
| Mamedova Mariya | Data cleaning, modelling, SHAP, validation |
| Makhanbetzhan Zhandos | Website, API, feeder simulation, GitHub |
| Dzhadrinova Diana | Report, presentation, related work |

Machine Learning System Design: final project, KBTU, 2026