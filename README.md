<div align="center">

# MIRAI

### AI-Powered Business Intelligence & Forecasting Platform

*"See Beyond. Predict Ahead."*

*React 19 · TypeScript · Tailwind CSS v4 · Express · Python 3.11 · Scikit-learn 1.6.1 · SciPy 1.14.1 · MLxtend 0.23.4 · Joblib 1.4.2*

</div>

---

## Project Overview

**MIRAI** is a full-stack, leak-free machine learning business intelligence and forecasting platform built for subscription analytics and academic/university AI & ML demonstration. It features an obsidian/charcoal/neon-violet futuristic research-lab interface (with light mode toggle and `Ctrl+K` / `⌘+K` command palette) backed by real Python `scikit-learn==1.6.1` models — never fabricated dashboard numbers.

> **Synthetic Dataset Disclosure:** Both `SaaS-ForecastAI/data/saas_customers.csv` (**17,075** longitudinal customer-month rows, **1,670** persistent accounts, `2025-01` to `2026-12`, `seed=42`) and `SaaS-ForecastAI/data/grocery_transactions.csv` (**2,400** baskets, **32** products for Market Basket Analysis) are **100% synthetic** and contain no real billing data or PII.

---

## Key Features (25 Interactive Pages)

- **Overview & Executive Intelligence**: Dashboard (Actual vs. ML Forecast MRR with `+3M`/`+6M`/`+12M` uncertainty bands, Acquisition vs. Retention, Subscription & Segment distributions, Recent Model Activity, Cohort & Usage heatmaps), Revenue Intelligence, Usage Analytics, Customer Analytics, Churn Intelligence & CLV.
- **ML Studio (21 Algorithms across 8 Python-Backed Labs)**:
  - **Regression Lab**: Linear Regression, Decision Tree, Random Forest (`MAE`, `MSE`, `RMSE`, `R²`, residuals, feature importance)
  - **Classification Lab**: Logistic Regression, Decision Tree, Random Forest, SVM (`linear`/`rbf`/`poly`), KNN + 2D decision boundaries (`Accuracy`, `Precision`, `Recall`, `F1`, `ROC-AUC`, `PR-AUC`, confusion matrix)
  - **Imbalanced Learning**: Baseline, Class-Weight Balanced, Random Oversampling, Random Undersampling, SMOTE (strictly train-only resampling)
  - **Clustering Lab**: K-Means (`k-means++` vs `random` + Elbow WCSS), K-Medoids (PAM), Agglomerative + SciPy dendrogram, DBSCAN, Gaussian Mixture Models (`AIC`/`BIC` + soft probabilities)
  - **Dimensionality Reduction**: PCA (scree, cumulative variance, loadings) & t-SNE
  - **Anomaly Detection**: Local Outlier Factor (LOF), k-NN Distance, Mahalanobis Distance + 3-way consensus overlap
  - **Association Rules (Market Basket)**: Apriori & FP-Growth (`mlxtend`) on the separate synthetic grocery dataset
  - **Model Comparison & Registry**: Train-only K-Fold CV, versioned `.joblib` persistence, CSV audit export
  - **Live Prediction**: Single-account real-time `.joblib` inference
- **Business Intelligence**: Scenario Simulator (explicitly labeled analytical what-if simulation), AI Insights, Customer Explorer (searchable, sortable, filterable table + CSV export), Customer Profiles, Segmentation, Reports (PDF 1.4, CSV, ZIP archives).
- **System**: Isolated CSV Data Management & Validation, Client-Side Google Drive OAuth Integration, Live Model Lab retraining, Settings.

---

## Architecture (Single Canonical Backend)

```text
Browser (React 19 + TypeScript + Tailwind v4 + Recharts + Motion)
        │
        │  HTTP /api/*  (same-origin, port 3000)
        ▼
Canonical Express Server (server.ts — Zod validation + Vite / dist static host)
        │
        │  child_process.spawn(PYTHON_EXECUTABLE, ..., { shell: false })
        │    default: "python" on Windows, "python3" on macOS/Linux
        ▼
Python ML Pipeline (SaaS-ForecastAI/src/*.py — scikit-learn==1.6.1)
        ├── models/*.joblib              (4 serialized sklearn 1.6.1 bundles)
        ├── models/runtime_models.json   (JSON fallback weights)
        ├── outputs/dashboard_summary.json
        ├── outputs/model_metrics.csv    (8 core regression train/test rows)
        └── outputs/ml_lab_metrics.csv   (143 consolidated rows across all 7 ML labs)
```

*Note: The internal Python package folder `SaaS-ForecastAI/` is intentionally preserved so all existing imports, relative paths, test scripts, and serialized `.joblib` references continue working with zero breakage.*

---

## Pinned Python Runtime (Compatibility)

Use **Python 3.10, 3.11, or 3.12** (recommended: **Python 3.11**). Prebuilt binary wheels for the exact pinned versions below are published for Python 3.10–3.12 (Python 3.13+ may fail to build from source on Windows without C++ build tools):

- `numpy==1.26.4`
- `pandas==2.2.3`
- `scipy==1.14.1`
- `scikit-learn==1.6.1` *(exact match required to unpickle `.joblib` RandomForest trees)*
- `joblib==1.4.2`
- `mlxtend==0.23.4`

---

## Windows Installation & Execution (PowerShell)

Extract `MIRAI-Full-Source.zip` and open PowerShell inside the `MIRAI\` folder (requires **Node.js 20+** and **Python 3.10–3.12**):

### 1. Python ML Environment
```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r SaaS-ForecastAI\requirements.txt

# Verify pinned package versions
python -c "import sklearn, numpy, pandas, scipy, joblib, mlxtend; print(sklearn.__version__, numpy.__version__, pandas.__version__, scipy.__version__, joblib.__version__, mlxtend.__version__)"
```
*(Command Prompt alternative for activation: `.venv\Scripts\activate.bat`)*

### 2. Configure Python Executable (Optional)
`server.ts` automatically invokes `python` on Windows (`python3` on macOS/Linux). To point Express directly at your virtual environment even without activating it:
```powershell
$env:PYTHON_EXECUTABLE = (Resolve-Path .\.venv\Scripts\python.exe).Path
```

### 3. Install Node Dependencies, Build & Start MIRAI
```powershell
npm install
npm run lint
npm run build
npm run dev
```
Open **http://localhost:3000** in your browser. API documentation is served at `http://localhost:3000/api/docs` and documented in `SaaS-ForecastAI/docs/API.md`.

### 4. Standalone ML Execution Commands (Optional)
```powershell
# Regenerate synthetic dataset
python SaaS-ForecastAI\src\generate_data.py

# Retrain all 4 core .joblib models
python SaaS-ForecastAI\src\train_models.py --n-estimators 40 --max-depth 10 --train-ratio 0.8

# Regenerate consolidated 143-row ML lab metrics CSV
python SaaS-ForecastAI\src\export_lab_metrics.py

# Run complete automated test suite (start npm run dev first to include live API tests)
python -m unittest discover -s SaaS-ForecastAI\tests -v
```

---

## macOS / Linux Setup

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r SaaS-ForecastAI/requirements.txt

npm install
npm run lint
npm run build
npm run dev
```

---

## Verified Core Metrics (`outputs/model_metrics.csv` & `churn_model.joblib`)

- **Revenue Forecasting (Holdout Test, 5,040 rows)**: Random Forest `R² = 0.9887`, `RMSE = $108.85`, `MAE = $48.75` vs. Linear Regression `R² = 0.9886`, `RMSE = $109.80`.
- **Usage Prediction (Holdout Test, 5,040 rows)**: Linear Regression `R² = 0.9894`, `RMSE = 14.54 MAU` vs. Random Forest `R² = 0.9891`, `RMSE = 14.77 MAU`.
- **Next-Month Churn Classification (Holdout Test, 5,040 rows, 3.70% base rate)**: Logistic Regression (`class_weight="balanced"`) `ROC-AUC = 0.9417`, `Recall = 0.8039` vs. Random Forest `ROC-AUC = 0.9332`, `F1 = 0.4444`.
- **K-Means Segmentation (`k = 4`)**: `Silhouette = 0.2738` across 4 centroid-labeled segments.
- **All 7 ML Labs**: See `SaaS-ForecastAI/outputs/ml_lab_metrics.csv` (`143` computed rows) and `SaaS-ForecastAI/README.md` for full tables.

---

## Security & GitHub Checklist

- Copy `.env.example` to `.env` if you need custom environment variables (`PYTHON_EXECUTABLE`, `PORT`).
- `.env`, `.env.local`, `node_modules/`, `dist/`, and `.venv/` are excluded from `MIRAI-Full-Source.zip` automatically.
- Total serialized model size is ~2.9 MB (well below GitHub's 100 MB file limit).

## License

MIT License — see `SaaS-ForecastAI/LICENSE`.
