"""Register the website model in the MLflow model registry.

Run from the repo root after notebooks 04-07:   python scripts/register_model.py

What it does:
1. logs a run "champion" in the experiment "petfit_registry" with the model's settings and its metrics
   from docs/results_all_models.csv;
2. registers the sklearn pipeline as the model "petfit-risk" (a new version on every run);
3. stores the features and the decision threshold as tags of that version and points the alias
   "champion" to it.

The API can then load it with:  PETFIT_MODEL_URI=models:/petfit-risk@champion
Open the registry with:          mlflow ui --backend-store-uri sqlite:///mlruns.db   (tab "Models")
"""
import json
import os
import warnings
from pathlib import Path

import joblib
import mlflow
import pandas as pd
from mlflow import MlflowClient

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parent.parent
NAME = "petfit-risk"
os.chdir(ROOT)  # model files of the registry go to ./mlartifacts, next to mlruns.db

mlflow.set_tracking_uri(f"sqlite:///{ROOT / 'mlruns.db'}")
if mlflow.get_experiment_by_name("petfit_registry") is None:
    # relative path: works on every laptop as long as commands run from the repo root
    mlflow.create_experiment("petfit_registry", artifact_location="mlartifacts")
mlflow.set_experiment("petfit_registry")

bundle = joblib.load(ROOT / "models" / "best_rf_xgb.joblib")
results = pd.read_csv(ROOT / "docs" / "results_all_models.csv")
row = results[(results["model"] == bundle["model"]) & (results["set"] == bundle["feature_set"])].iloc[0]

with mlflow.start_run(run_name=f"champion_{bundle['model']}_set{bundle['feature_set']}"):
    mlflow.log_params({"model": bundle["model"], "feature_set": bundle["feature_set"],
                       "threshold": bundle["threshold"], "n_features": len(bundle["features"])})
    mlflow.log_metrics({k: float(row[k]) for k in ["cv_pr_auc", "cv_pr_auc_std", "recall", "precision", "f1", "roc_auc", "pr_auc"]})
    # cloudpickle: the same format as joblib, loads in any MLflow version; "name" is MLflow 3, "artifact_path" MLflow 2
    kwargs = dict(registered_model_name=NAME, serialization_format="cloudpickle")
    try:
        info = mlflow.sklearn.log_model(bundle["pipeline"], name="model", **kwargs)
    except TypeError:
        info = mlflow.sklearn.log_model(bundle["pipeline"], artifact_path="model", **kwargs)

client = MlflowClient()
version = info.registered_model_version
for key, value in {"features": json.dumps(bundle["features"]), "threshold": str(bundle["threshold"]),
                   "model": bundle["model"], "feature_set": bundle["feature_set"]}.items():
    client.set_model_version_tag(NAME, version, key, value)
client.set_registered_model_alias(NAME, "champion", version)
client.update_model_version(NAME, version, description=(
    f"{bundle['model']} on feature set {bundle['feature_set']}: CV PR-AUC {row['cv_pr_auc']:.3f}, "
    f"test recall {row['recall']:.2f}. Served by the PetFit API."))
print(f"Registered {NAME} version {version} with alias 'champion'")
