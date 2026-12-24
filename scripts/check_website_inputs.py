"""Compare the website model on all survey features and on the website's 14 questions only.

The website asks 14 questions; the saved pipeline fills the other survey columns with typical values.
This script measures what that costs. The model is not retrained for the test-set rows; for the CV rows
it is refitted on the training folds. The simple baselines are added for comparison.

Run from the repo root:  python scripts/check_website_inputs.py
Output: docs/results_website_inputs.csv
"""
import sys
import warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.metrics import average_precision_score, f1_score, precision_score, recall_score, roc_auc_score

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from app.model import GROUPS  # noqa: E402  which survey columns belong to which website question

DATA = ROOT / "data" / "processed"
bundle = joblib.load(ROOT / "models" / "best_rf_xgb.joblib")
pipe, features, threshold = bundle["pipeline"], bundle["features"], bundle["threshold"]

food = pd.read_csv(DATA / "food_features_by_diet.csv")[["diet_type"] + bundle["food_cols"]]
train = pd.read_csv(DATA / "train.csv").merge(food, on="diet_type", how="left")
test = pd.read_csv(DATA / "test.csv").merge(food, on="diet_type", how="left")
asked = {c for cols in GROUPS.values() for c in cols}


def website_only(df):
    """Hide every column that the website does not ask about."""
    X = df[features].copy()
    X[[c for c in features if c not in asked]] = np.nan
    return X


def cv_pr_auc(prepare):
    scores = []
    for fold in sorted(train["cv_fold"].unique()):
        fit, val = train[train["cv_fold"] != fold], train[train["cv_fold"] == fold]
        model = clone(pipe).fit(fit[features], fit["at_risk"])
        scores.append(average_precision_score(val["at_risk"], model.predict_proba(prepare(val))[:, 1]))
    return np.mean(scores), np.std(scores)


y, rows = test["at_risk"].astype(int), []
for name, prepare in [("all 101 features", lambda d: d[features]), ("website questions only", website_only)]:
    p = pipe.predict_proba(prepare(test))[:, 1]
    mean, std = cv_pr_auc(prepare)
    rows.append({"input": name, "cv_pr_auc": mean, "cv_pr_auc_std": std, "recall": recall_score(y, p >= threshold),
                 "precision": precision_score(y, p >= threshold), "f1": f1_score(y, p >= threshold),
                 "roc_auc": roc_auc_score(y, p), "pr_auc": average_precision_score(y, p)})
everyone = np.ones(len(y))
rows.append({"input": "baseline: every cat at risk", "cv_pr_auc": train["at_risk"].mean(), "cv_pr_auc_std": np.nan,
             "recall": 1.0, "precision": y.mean(), "f1": f1_score(y, everyone), "roc_auc": 0.5, "pr_auc": y.mean()})

out = pd.DataFrame(rows).round(3)
out.to_csv(ROOT / "docs" / "results_website_inputs.csv", index=False)
print(out.to_string(index=False))
