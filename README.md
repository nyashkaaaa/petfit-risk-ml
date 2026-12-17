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

## Architecture
![Architecture](docs/architecture.png)

Owner questionnaire (Streamlit) → FastAPI `POST /predict` → model + SHAP →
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

# 2. Start the API
uvicorn app.api:app --reload

# 3. Start the website (in a second terminal)
streamlit run app/streamlit_app.py
```
Open http://localhost:8501 in your browser.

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