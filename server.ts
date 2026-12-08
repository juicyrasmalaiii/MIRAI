import { spawn } from 'child_process';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const PROJECT_DIR = path.resolve(__dirname, 'SaaS-ForecastAI');
const SUMMARY_PATH = path.resolve(PROJECT_DIR, 'outputs', 'dashboard_summary.json');
const DATASET_PATH = path.resolve(PROJECT_DIR, 'data', 'saas_customers.csv');
const METRICS_PATH = path.resolve(PROJECT_DIR, 'outputs', 'model_metrics.csv');
const LAB_METRICS_PATH = path.resolve(PROJECT_DIR, 'outputs', 'ml_lab_metrics.csv');
const NOTEBOOK_PATH = path.resolve(PROJECT_DIR, 'notebooks', 'SaaS_ForecastAI.ipynb');
const PREDICT_SCRIPT = path.resolve(PROJECT_DIR, 'src', 'predict.py');
const VALIDATE_CSV_SCRIPT = path.resolve(PROJECT_DIR, 'src', 'validate_csv.py');
const TRAIN_SCRIPT = path.resolve(PROJECT_DIR, 'src', 'train_models.py');
const REPORT_SCRIPT = path.resolve(PROJECT_DIR, 'src', 'report_generator.py');
const ML_LAB_SCRIPT = path.resolve(PROJECT_DIR, 'src', 'ml_lab_cli.py');
const GROCERY_PATH = path.resolve(PROJECT_DIR, 'data', 'grocery_transactions.csv');

function resolvePythonExecutable(): string {
  const configured = (process.env.PYTHON_EXECUTABLE || '').trim();
  if (configured.length > 0) {
    return configured;
  }
  return process.platform === 'win32' ? 'python' : 'python3';
}

const PYTHON_EXECUTABLE = resolvePythonExecutable();

function formatPythonError(stderr: string, fallback: string): string {
  const trimmed = stderr.trim();
  if (trimmed) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      // Fall through to plain-text diagnostics.
    }
    const modMatch = trimmed.match(/ModuleNotFoundError:\s*No module named ['"]([^'"]+)['"]/i);
    if (modMatch) {
      return `Missing Python dependency '${modMatch[1]}'. Install pinned packages with: pip install -r SaaS-ForecastAI/requirements.txt`;
    }
    if (/incompatible dtype|_tree\.Tree|node array from the pickle/i.test(trimmed)) {
      return 'Serialized .joblib model is incompatible with the installed scikit-learn version. Install scikit-learn==1.6.1 or retrain via SaaS-ForecastAI/src/train_models.py.';
    }
    const lastLine = trimmed.split(/\r?\n/).filter(Boolean).pop();
    if (lastLine) {
      return lastLine.slice(0, 320);
    }
  }
  return fallback;
}

function formatSpawnError(err: NodeJS.ErrnoException): string {
  if (err.code === 'ENOENT') {
    return `Python executable '${PYTHON_EXECUTABLE}' was not found on PATH. Install Python 3.10–3.12 or set PYTHON_EXECUTABLE (e.g., .venv\\Scripts\\python.exe on Windows).`;
  }
  return `Unable to invoke Python ML runtime (${PYTHON_EXECUTABLE}): ${err.message}`;
}

const PredictionInputSchema = z.object({
  subscription_plan: z.enum(['Starter', 'Growth', 'Business', 'Enterprise']),
  monthly_subscription_fee: z.number().finite().min(1).max(50000),
  monthly_recurring_revenue: z.number().finite().min(0).max(250000).optional(),
  customer_age: z.number().finite().min(18).max(100),
  subscription_duration: z.number().finite().min(1).max(240),
  monthly_active_users: z.number().finite().min(0).max(10000),
  login_frequency: z.number().finite().min(0).max(120),
  avg_session_duration: z.number().finite().min(0).max(300),
  feature_usage: z.number().finite().min(0).max(100),
  support_tickets: z.number().finite().min(0).max(100),
  acquisition_channel: z.enum([
    'Organic Search',
    'Product-Led Growth',
    'Paid Search',
    'Direct Sales',
    'Partner Referral',
  ]),
  churn_status: z.enum(['Active', 'Churned']),
});

const CsvImportSchema = z.object({
  filename: z.string().min(1).max(120).regex(/^[a-zA-Z0-9._ -]+$/),
  csv: z.string().min(1).max(4_500_000),
});

const RetrainSchema = z.object({
  n_estimators: z.number().int().min(10).max(80).default(40),
  max_depth: z.number().int().min(4).max(16).default(10),
  min_samples_leaf: z.number().int().min(2).max(20).default(8),
  train_ratio: z.number().finite().min(0.65).max(0.88).default(0.8),
});

const SimulationSchema = z.object({
  horizon_months: z.number().int().min(1).max(24).default(12),
  monthly_growth_pct: z.number().finite().min(-15).max(30).default(4.5),
  monthly_churn_pct: z.number().finite().min(0.2).max(25).default(3.7),
  price_change_pct: z.number().finite().min(-40).max(60).default(0),
  monthly_new_customers: z.number().int().min(0).max(2000).default(55),
  plan_mix: z.object({
    Starter: z.number().finite().min(0).max(100),
    Growth: z.number().finite().min(0).max(100),
    Business: z.number().finite().min(0).max(100),
    Enterprise: z.number().finite().min(0).max(100),
  }).optional(),
});

const ALLOWED_REPORT_TYPES = new Set(['forecast', 'segmentation', 'performance', 'churn', 'insights']);
const ALLOWED_REPORT_FORMATS = new Set(['pdf', 'csv']);
const CUSTOMER_ID_RE = /^[A-Za-z0-9_-]{2,32}$/;
const VERSION_ID_RE = /^[a-zA-Z0-9_-]{3,48}$/;

const NUMERIC_FEATURE_ENUM = z.enum([
  'monthly_subscription_fee',
  'monthly_recurring_revenue',
  'customer_age',
  'subscription_duration',
  'monthly_active_users',
  'login_frequency',
  'avg_session_duration',
  'feature_usage',
  'support_tickets',
]);

const LabRegressionSchema = z.object({
  target: z.enum(['next_month_revenue', 'next_month_active_users']).default('next_month_revenue'),
  algorithms: z.array(z.enum(['linear_regression', 'decision_tree', 'random_forest'])).min(1).max(3).optional(),
  selected_algorithm: z.enum(['linear_regression', 'decision_tree', 'random_forest']).default('random_forest'),
  train_ratio: z.number().finite().min(0.65).max(0.88).default(0.8),
  cv_folds: z.number().int().min(0).max(5).default(0),
  seed: z.number().int().min(0).max(9999).default(42),
  params: z.object({
    n_estimators: z.number().int().min(10).max(80).optional(),
    max_depth: z.number().int().min(2).max(20).optional(),
    min_samples_leaf: z.number().int().min(1).max(40).optional(),
  }).optional(),
});

const LabClassificationSchema = z.object({
  algorithms: z.array(z.enum(['logistic_regression', 'decision_tree', 'random_forest', 'svm', 'knn'])).min(1).max(5).optional(),
  selected_algorithm: z.enum(['logistic_regression', 'decision_tree', 'random_forest', 'svm', 'knn']).default('logistic_regression'),
  split_mode: z.enum(['stratified', 'chronological']).default('stratified'),
  test_size: z.number().finite().min(0.15).max(0.35).default(0.2),
  boundary_mode: z.enum(['saas_2d', 'make_moons', 'make_circles']).default('saas_2d'),
  feature_x: NUMERIC_FEATURE_ENUM.default('login_frequency'),
  feature_y: NUMERIC_FEATURE_ENUM.default('support_tickets'),
  cv_folds: z.number().int().min(0).max(5).default(0),
  seed: z.number().int().min(0).max(9999).default(42),
  params: z.object({
    C: z.number().finite().min(0.05).max(20).optional(),
    max_depth: z.number().int().min(2).max(18).optional(),
    min_samples_leaf: z.number().int().min(1).max(40).optional(),
    n_estimators: z.number().int().min(10).max(80).optional(),
    svm_kernel: z.enum(['linear', 'rbf', 'poly']).optional(),
    svm_degree: z.number().int().min(2).max(5).optional(),
    n_neighbors: z.number().int().min(1).max(45).optional(),
    knn_weights: z.enum(['uniform', 'distance']).optional(),
    knn_metric: z.enum(['euclidean', 'manhattan']).optional(),
    class_weight: z.enum(['balanced', 'none']).optional(),
  }).optional(),
});

const LabImbalancedSchema = z.object({
  classifier: z.enum(['logistic_regression', 'random_forest', 'decision_tree']).default('logistic_regression'),
  sampling_ratio: z.number().finite().min(0.15).max(1.0).default(0.5),
  k_neighbors: z.number().int().min(2).max(15).default(5),
  split_mode: z.enum(['chronological', 'stratified']).default('chronological'),
  seed: z.number().int().min(0).max(9999).default(42),
});

const LabClusteringSchema = z.object({
  algorithm: z.enum(['kmeans', 'kmedoids', 'agglomerative', 'dbscan', 'gmm']).default('kmeans'),
  n_clusters: z.number().int().min(2).max(9).default(4),
  metric: z.enum(['euclidean', 'manhattan', 'cosine']).default('euclidean'),
  kmeans_init: z.enum(['k-means++', 'random']).default('k-means++'),
  linkage_method: z.enum(['ward', 'average', 'complete']).default('ward'),
  dbscan_eps: z.number().finite().min(0.2).max(5.0).default(1.25),
  dbscan_min_samples: z.number().int().min(3).max(40).default(8),
  gmm_covariance: z.enum(['full', 'tied', 'diag', 'spherical']).default('full'),
  max_samples: z.number().int().min(150).max(1083).default(650),
  seed: z.number().int().min(0).max(9999).default(42),
});

const LabDimRedSchema = z.object({
  selected_features: z.array(NUMERIC_FEATURE_ENUM).min(2).max(9).optional(),
  standardize: z.boolean().default(true),
  perplexity: z.number().finite().min(5).max(50).default(30),
  max_samples: z.number().int().min(120).max(600).default(380),
  include_tsne: z.boolean().default(true),
  seed: z.number().int().min(0).max(9999).default(42),
});

const LabBasketSchema = z.object({
  algorithm: z.enum(['apriori', 'fpgrowth', 'both']).default('fpgrowth'),
  min_support: z.number().finite().min(0.015).max(0.5).default(0.05),
  min_confidence: z.number().finite().min(0.1).max(0.99).default(0.45),
  min_lift: z.number().finite().min(0.5).max(10.0).default(1.2),
  max_rules: z.number().int().min(5).max(80).default(40),
});

const LabAnomalySchema = z.object({
  selected_features: z.array(NUMERIC_FEATURE_ENUM).min(2).max(7).optional(),
  contamination: z.number().finite().min(0.01).max(0.25).default(0.05),
  n_neighbors: z.number().int().min(5).max(60).default(20),
  active_method: z.enum(['lof', 'knn', 'mahalanobis']).default('lof'),
  seed: z.number().int().min(0).max(9999).default(42),
});

const LabRegistrySaveSchema = z.object({
  task_type: z.enum(['regression', 'classification']),
  algorithm: z.enum([
    'linear_regression',
    'logistic_regression',
    'decision_tree',
    'random_forest',
    'svm',
    'knn',
  ]),
  target: z.enum(['next_month_revenue', 'next_month_active_users', 'next_month_churn']).optional(),
  cv_folds: z.number().int().min(2).max(5).default(3),
  notes: z.string().max(200).default(''),
  seed: z.number().int().min(0).max(9999).default(42),
  params: z.record(z.string(), z.union([z.number(), z.string()])).optional(),
});

type DashboardCache = Record<string, unknown>;
let cachedSummary: DashboardCache | null = null;
let isRetraining = false;

function loadDashboardSummary(): DashboardCache {
  if (cachedSummary) {
    return cachedSummary;
  }
  if (!fs.existsSync(SUMMARY_PATH)) {
    throw new Error('Dashboard summary artifact not found. Run SaaS-ForecastAI/src/train_models.py first.');
  }
  const raw = fs.readFileSync(SUMMARY_PATH, 'utf-8');
  cachedSummary = JSON.parse(raw) as DashboardCache;
  return cachedSummary;
}

function runPythonJson(
  scriptPath: string,
  args: string[],
  stdinPayload: unknown | null,
  timeoutMs: number,
  maxStdoutBytes = 512_000,
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const child = spawn(PYTHON_EXECUTABLE, [scriptPath, ...args], {
      cwd: PROJECT_DIR,
      shell: false,
      stdio: [stdinPayload !== null ? 'pipe' : 'ignore', 'pipe', 'pipe'],
    });

    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error('Python process timed out.'));
    }, timeoutMs);

    let stdout = '';
    let stderr = '';

    child.stdout?.on('data', (chunk: Buffer) => {
      if (stdout.length < maxStdoutBytes) {
        stdout += chunk.toString('utf-8');
      }
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < 64_000) {
        stderr += chunk.toString('utf-8');
      }
    });

    child.on('error', (err: NodeJS.ErrnoException) => {
      clearTimeout(timeout);
      reject(new Error(formatSpawnError(err)));
    });

    child.on('close', (code) => {
      clearTimeout(timeout);
      if (code !== 0) {
        reject(new Error(formatPythonError(stderr, 'Python process exited with an error.')));
        return;
      }
      try {
        resolve(JSON.parse(stdout) as Record<string, unknown>);
      } catch {
        reject(new Error('Malformed JSON returned by Python runtime.'));
      }
    });

    if (stdinPayload !== null && child.stdin) {
      child.stdin.write(JSON.stringify(stdinPayload));
      child.stdin.end();
    }
  });
}

function safeFileExists(target: string): boolean {
  const resolved = path.resolve(target);
  return resolved.startsWith(PROJECT_DIR + path.sep) && fs.existsSync(resolved);
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Lightweight structured logging for API endpoints (no sensitive payloads logged)
  app.use('/api', (req: Request, res: Response, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const ms = Date.now() - start;
      console.log(JSON.stringify({ type: 'api', method: req.method, path: req.path, status: res.statusCode, ms }));
    });
    next();
  });

  app.get('/api/docs', (_req: Request, res: Response) => {
    res.json({
      title: 'MIRAI REST API',
      subtitle: 'AI-Powered Business Intelligence & Forecasting Platform — See Beyond. Predict Ahead.',
      version: '2.0.0',
      note: 'All ML predictions, clustering, and report generation run in Python scikit-learn.',
      endpoints: [
        { method: 'GET', path: '/api/health', description: 'Runtime health and model readiness flags.' },
        { method: 'GET', path: '/api/dashboard', description: 'Complete dashboard payload from trained artifacts.' },
        { method: 'GET', path: '/api/metrics/dashboard', description: 'KPIs, metadata, monthly trends, and MRR growth decomposition.' },
        { method: 'GET', path: '/api/forecasts/revenue?horizon=12', description: 'Revenue forecasts for 1, 3, 6, or 12 months with residual uncertainty bands.' },
        { method: 'GET', path: '/api/predictions/usage', description: 'Usage model metrics, actual vs predicted scatter, heatmaps, and declining-usage alerts.' },
        { method: 'GET', path: '/api/predictions/churn', description: 'Dedicated next-period churn classifier metrics, risk distribution, and watchlist.' },
        { method: 'GET', path: '/api/segmentation', description: 'K-Means (k=4) behavioral cluster summaries and scatter sample.' },
        { method: 'GET', path: '/api/customers', description: 'Filterable customer directory (?search, ?plan, ?segment, ?risk).' },
        { method: 'GET', path: '/api/customers/:id', description: 'Individual customer profile with longitudinal activity timeline.' },
        { method: 'GET', path: '/api/insights', description: 'Deterministic dataset-derived business insights and CLV analysis.' },
        { method: 'GET', path: '/api/models/performance', description: 'Train/test model comparison, feature importances, and training history.' },
        { method: 'POST', path: '/api/predict', description: 'Live scikit-learn (.joblib) inference for a single customer record.' },
        { method: 'POST', path: '/api/simulate', description: 'Analytical what-if revenue simulation (explicitly labeled as simulation, not ML).' },
        { method: 'POST', path: '/api/retrain', description: 'Retrain all scikit-learn models with custom hyperparameters.' },
        { method: 'POST', path: '/api/import/validate', description: 'Validate an uploaded CSV file isolated from the demonstration dataset.' },
        { method: 'GET', path: '/api/export/:type?format=pdf|csv', description: 'Download PDF 1.4 or CSV reports (forecast, segmentation, performance, churn, insights).' },
        { method: 'GET', path: '/api/download/dataset', description: 'Download the synthetic longitudinal CSV dataset.' },
        { method: 'GET', path: '/api/download/metrics', description: 'Download core regression train/test evaluation metrics CSV.' },
        { method: 'GET', path: '/api/download/lab-metrics', description: 'Download consolidated evaluation metrics CSV across all ML labs.' },
        { method: 'GET', path: '/api/download/notebook', description: 'Download the reproducible Jupyter notebook (.ipynb).' },
        { method: 'GET', path: '/api/download/grocery-dataset', description: 'Download the separate synthetic grocery transactions CSV.' },
        { method: 'GET', path: '/api/download/models', description: 'Download all serialized scikit-learn 1.6.1 .joblib models & metrics (MIRAI-Models.zip).' },
        { method: 'GET', path: '/api/download/project', description: 'Download the complete GitHub-ready MIRAI-Full-Source.zip archive.' },
        { method: 'POST', path: '/api/lab/regression', description: 'Run Linear, Decision Tree, and Random Forest regression comparison.' },
        { method: 'POST', path: '/api/lab/classification', description: 'Run Logistic, Decision Tree, Random Forest, SVM, and KNN classification + 2D decision boundary.' },
        { method: 'POST', path: '/api/lab/imbalanced', description: 'Compare baseline, class-weight, oversampling, undersampling, and SMOTE on churn.' },
        { method: 'POST', path: '/api/lab/clustering', description: 'Run K-Means, K-Medoids, Agglomerative, DBSCAN, or GMM clustering + diagnostics.' },
        { method: 'POST', path: '/api/lab/dimred', description: 'Run PCA (variance + loadings) and t-SNE 2D projections.' },
        { method: 'POST', path: '/api/lab/basket', description: 'Run Apriori & FP-Growth association rule mining on synthetic grocery dataset.' },
        { method: 'POST', path: '/api/lab/anomaly', description: 'Run LOF, k-NN distance, and Mahalanobis anomaly detection.' },
        { method: 'GET', path: '/api/lab/registry', description: 'List saved versioned experiment models.' },
        { method: 'POST', path: '/api/lab/registry/save', description: 'Train and save a versioned .joblib model artifact with CV metadata.' },
        { method: 'DELETE', path: '/api/lab/registry/:id', description: 'Delete a saved versioned model artifact.' },
        { method: 'GET', path: '/api/lab/registry/export', description: 'Export saved model registry history as CSV.' },
      ],
    });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      datasetReady: safeFileExists(DATASET_PATH),
      modelsReady: safeFileExists(path.resolve(PROJECT_DIR, 'models', 'revenue_model.joblib')),
      churnModelReady: safeFileExists(path.resolve(PROJECT_DIR, 'models', 'churn_model.joblib')),
      labMetricsReady: safeFileExists(LAB_METRICS_PATH),
      pythonCommand: path.basename(PYTHON_EXECUTABLE),
      isRetraining,
    });
  });

  app.get('/api/dashboard', (_req: Request, res: Response) => {
    try {
      res.json(loadDashboardSummary());
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load dashboard metrics.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/metrics/dashboard', (_req: Request, res: Response) => {
    try {
      const s = loadDashboardSummary();
      res.json({
        meta: s.meta,
        kpis: s.kpis,
        monthly_trends: s.monthly_trends,
        mrr_decomposition: s.mrr_decomposition,
        plan_breakdown: s.plan_breakdown,
        channel_breakdown: s.channel_breakdown,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load metrics.' });
    }
  });

  app.get('/api/forecasts/revenue', (req: Request, res: Response) => {
    try {
      const s = loadDashboardSummary();
      const rawH = Number(req.query.horizon || 12);
      const horizon = [1, 3, 6, 12].includes(rawH) ? rawH : 12;
      const forecast = Array.isArray(s.future_forecast) ? s.future_forecast.slice(0, horizon) : [];
      res.json({
        horizon_months: horizon,
        forecast,
        metrics: (s.metrics as Record<string, unknown>)?.revenue,
        monthly_test_comparison: s.monthly_test_comparison,
        uncertainty_note: 'Residual-based 95% bands derived from out-of-time monthly holdout RMSE scaled by sqrt(horizon).',
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load revenue forecast.' });
    }
  });

  app.get('/api/predictions/usage', (_req: Request, res: Response) => {
    try {
      const s = loadDashboardSummary();
      res.json({
        metrics: (s.metrics as Record<string, unknown>)?.usage,
        scatter: (s.scatter as Record<string, unknown>)?.usage,
        histograms: s.histograms,
        monthly_usage_heatmap: (s.heatmaps as Record<string, unknown>)?.monthly_usage,
        declining_usage_alerts: s.declining_usage_alerts,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load usage predictions.' });
    }
  });

  app.get('/api/predictions/churn', (_req: Request, res: Response) => {
    try {
      const s = loadDashboardSummary();
      res.json(s.churn_analysis);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load churn predictions.' });
    }
  });

  app.get('/api/segmentation', (_req: Request, res: Response) => {
    try {
      const s = loadDashboardSummary();
      res.json({
        silhouette_score: (s.meta as Record<string, unknown>)?.silhouette_score,
        inertia: (s.meta as Record<string, unknown>)?.kmeans_inertia,
        segments: s.segments,
        scatter: s.segment_scatter,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load segmentation.' });
    }
  });

  app.get('/api/customers', (req: Request, res: Response) => {
    try {
      const s = loadDashboardSummary();
      const rows = (Array.isArray(s.explorer_sample) ? s.explorer_sample : []) as Array<Record<string, unknown>>;
      const q = String(req.query.search || '').trim().toLowerCase();
      const plan = String(req.query.plan || '').trim();
      const segment = String(req.query.segment || '').trim();
      const risk = String(req.query.risk || '').trim();
      const filtered = rows.filter((r) => {
        if (q && !String(r.customer_id || '').toLowerCase().includes(q) && !String(r.plan || '').toLowerCase().includes(q)) {
          return false;
        }
        if (plan && plan !== 'All' && r.plan !== plan) return false;
        if (segment && segment !== 'All' && r.segment !== segment) return false;
        if (risk && risk !== 'All' && r.risk_tier !== risk) return false;
        return true;
      });
      res.json({ total: filtered.length, customers: filtered });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to query customers.' });
    }
  });

  app.get('/api/customers/:id', (req: Request, res: Response) => {
    const cid = String(req.params.id || '').trim();
    if (!CUSTOMER_ID_RE.test(cid)) {
      res.status(400).json({ error: 'Invalid customer ID format.' });
      return;
    }
    try {
      const s = loadDashboardSummary();
      const rows = (Array.isArray(s.explorer_sample) ? s.explorer_sample : []) as Array<Record<string, unknown>>;
      const found = rows.find((r) => String(r.customer_id) === cid);
      if (!found) {
        res.status(404).json({ error: `Customer '${cid}' not found in latest active directory.` });
        return;
      }
      res.json(found);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load customer profile.' });
    }
  });

  app.get('/api/insights', (_req: Request, res: Response) => {
    try {
      const s = loadDashboardSummary();
      res.json({ insights: s.business_insights, clv: s.clv });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load business insights.' });
    }
  });

  app.get('/api/models/performance', (_req: Request, res: Response) => {
    try {
      const s = loadDashboardSummary();
      res.json({
        meta: s.meta,
        metrics: s.metrics,
        churn_metrics: (s.churn_analysis as Record<string, unknown>)?.metrics,
        feature_importances: s.feature_importances,
        training_history: s.training_history ?? [],
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load model performance.' });
    }
  });

  app.post('/api/simulate', (req: Request, res: Response) => {
    const parsed = SimulationSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid simulation parameters.', details: parsed.error.issues.map((i) => i.message) });
      return;
    }
    try {
      const s = loadDashboardSummary();
      const kpis = s.kpis as Record<string, number>;
      const baseMrr = Number(kpis.current_mrr || 150_000);
      const baseArpu = Number(kpis.arpu || 250);
      const { horizon_months, monthly_growth_pct, monthly_churn_pct, price_change_pct, monthly_new_customers, plan_mix } = parsed.data;

      const planArpu: Record<string, number> = { Starter: 65, Growth: 215, Business: 560, Enterprise: 1580 };
      let blendedNewArpu = baseArpu;
      if (plan_mix) {
        const totalMix = plan_mix.Starter + plan_mix.Growth + plan_mix.Business + plan_mix.Enterprise;
        if (totalMix > 0) {
          blendedNewArpu =
            (plan_mix.Starter * planArpu.Starter +
              plan_mix.Growth * planArpu.Growth +
              plan_mix.Business * planArpu.Business +
              plan_mix.Enterprise * planArpu.Enterprise) / totalMix;
        }
      }
      const priceMult = 1 + price_change_pct / 100;
      const runCurve = (gDelta: number, cDelta: number, acqMult: number) => {
        const pts: number[] = [];
        let mrr = baseMrr * priceMult;
        for (let m = 1; m <= horizon_months; m++) {
          const g = Math.max(-0.2, (monthly_growth_pct + gDelta) / 100);
          const c = Math.max(0.002, (monthly_churn_pct + cDelta) / 100);
          const acq = monthly_new_customers * acqMult * blendedNewArpu * priceMult;
          mrr = Math.max(0, mrr * (1 + g - c) + acq * 0.35);
          pts.push(Math.round(mrr));
        }
        return pts;
      };
      const pessimistic = runCurve(-1.5, 1.4, 0.8);
      const realistic = runCurve(0, 0, 1.0);
      const optimistic = runCurve(1.8, -1.0, 1.25);

      const points = Array.from({ length: horizon_months }, (_, i) => ({
        month_offset: `M+${i + 1}`,
        pessimistic: pessimistic[i],
        realistic: realistic[i],
        optimistic: optimistic[i],
      }));
      res.json({
        is_simulation: true,
        disclaimer: 'Analytical scenario simulation based on user-supplied assumptions — not a trained ML forecast.',
        base_mrr: Math.round(baseMrr),
        blended_new_arpu: Math.round(blendedNewArpu * priceMult),
        points,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Simulation failed.' });
    }
  });

  app.post('/api/predict', async (req: Request, res: Response) => {
    const parsed = PredictionInputSchema.safeParse(req.body);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
      res.status(400).json({ error: 'Invalid input parameters.', details: issues });
      return;
    }

    try {
      const result = await runPythonJson(PREDICT_SCRIPT, ['--stdin'], parsed.data, 12_000);
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Prediction request failed.';
      res.status(500).json({ error: msg });
    }
  });

  // Data Import Center: validate uploaded CSV (isolated from demonstration dataset)
  app.post('/api/import/validate', express.json({ limit: '5mb' }), async (req: Request, res: Response) => {
    const parsed = CsvImportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid CSV upload payload. Check filename and file size (max 4.5 MB).' });
      return;
    }

    try {
      const result = await runPythonJson(
        VALIDATE_CSV_SCRIPT,
        [],
        parsed.data,
        15_000,
        8_000_000,
      );
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'CSV validation failed.';
      res.status(400).json({ error: msg });
    }
  });

  // Model Lab: live scikit-learn model retraining with validated hyperparameters
  app.post('/api/retrain', async (req: Request, res: Response) => {
    if (isRetraining) {
      res.status(409).json({ error: 'Model training is already in progress. Please wait.' });
      return;
    }
    const parsed = RetrainSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
      res.status(400).json({ error: 'Invalid hyperparameters.', details: issues });
      return;
    }

    isRetraining = true;
    try {
      const { n_estimators, max_depth, min_samples_leaf, train_ratio } = parsed.data;
      const args = [
        '--n-estimators', String(n_estimators),
        '--max-depth', String(max_depth),
        '--min-samples-leaf', String(min_samples_leaf),
        '--train-ratio', String(train_ratio),
        '--json-out',
      ];
      await runPythonJson(TRAIN_SCRIPT, args, null, 60_000);
      cachedSummary = null;
      const updated = loadDashboardSummary();
      res.json({ status: 'ok', summary: updated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Model retraining failed.';
      res.status(500).json({ error: msg });
    } finally {
      isRetraining = false;
    }
  });

  // Export Center: downloadable PDF 1.4 & CSV reports
  app.get('/api/export/:type', (req: Request, res: Response) => {
    const reportType = String(req.params.type || '').toLowerCase();
    const fmt = String(req.query.format || 'pdf').toLowerCase();

    if (!ALLOWED_REPORT_TYPES.has(reportType) || !ALLOWED_REPORT_FORMATS.has(fmt)) {
      res.status(400).json({ error: 'Unsupported report type or format.' });
      return;
    }

    const mime = fmt === 'pdf' ? 'application/pdf' : 'text/csv; charset=utf-8';
    const filename = `mirai_${reportType}_report.${fmt}`;
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    const child = spawn(PYTHON_EXECUTABLE, [REPORT_SCRIPT, '--type', reportType, '--format', fmt], {
      cwd: PROJECT_DIR,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 16_000) stderr += chunk.toString('utf-8');
    });

    child.stdout.pipe(res);
    child.on('error', (err: NodeJS.ErrnoException) => {
      if (!res.headersSent) {
        res.removeHeader('Content-Disposition');
        res.status(500).type('application/json').json({ error: formatSpawnError(err) });
      }
    });
    child.on('close', (code) => {
      if (code !== 0 && !res.headersSent) {
        res.removeHeader('Content-Disposition');
        res
          .status(500)
          .type('application/json')
          .json({ error: formatPythonError(stderr, 'Report generator exited with an error.') });
      }
    });
  });

  app.get('/api/download/dataset', (_req: Request, res: Response) => {
    if (!safeFileExists(DATASET_PATH)) {
      res.status(404).json({ error: 'Dataset file not found.' });
      return;
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="saas_customers.csv"');
    fs.createReadStream(DATASET_PATH).pipe(res);
  });

  app.get('/api/download/metrics', (_req: Request, res: Response) => {
    if (!safeFileExists(METRICS_PATH)) {
      res.status(404).json({ error: 'Model metrics CSV not found.' });
      return;
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="model_metrics.csv"');
    fs.createReadStream(METRICS_PATH).pipe(res);
  });

  app.get('/api/download/lab-metrics', (_req: Request, res: Response) => {
    if (!safeFileExists(LAB_METRICS_PATH)) {
      res.status(404).json({
        error: 'ML lab metrics CSV not found. Run SaaS-ForecastAI/src/export_lab_metrics.py to generate it.',
      });
      return;
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ml_lab_metrics.csv"');
    fs.createReadStream(LAB_METRICS_PATH).pipe(res);
  });

  app.get('/api/download/notebook', (_req: Request, res: Response) => {
    if (!safeFileExists(NOTEBOOK_PATH)) {
      res.status(404).json({ error: 'Jupyter notebook file not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/x-ipynb+json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="MIRAI_ML_Pipeline.ipynb"');
    fs.createReadStream(NOTEBOOK_PATH).pipe(res);
  });

  app.get('/api/download/grocery-dataset', (_req: Request, res: Response) => {
    if (!safeFileExists(GROCERY_PATH)) {
      res.status(404).json({ error: 'Synthetic grocery dataset not found.' });
      return;
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="grocery_transactions.csv"');
    fs.createReadStream(GROCERY_PATH).pipe(res);
  });

  // =========================================================================
  // Advanced B.Tech AI & ML Lab Endpoints (all backed by real Python modules)
  // =========================================================================
  const registerLabPost = <T extends z.ZodTypeAny>(
    route: string,
    cmd: string,
    schema: T,
    timeoutMs = 45_000,
    maxBytes = 4_000_000,
  ) => {
    app.post(route, async (req: Request, res: Response) => {
      const parsed = schema.safeParse(req.body ?? {});
      if (!parsed.success) {
        const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
        res.status(400).json({ error: 'Invalid ML Lab parameters.', details: issues });
        return;
      }
      try {
        const out = await runPythonJson(ML_LAB_SCRIPT, [cmd], parsed.data, timeoutMs, maxBytes);
        res.json(out);
      } catch (err) {
        const msg = err instanceof Error ? err.message : `ML Lab command (${cmd}) failed.`;
        res.status(500).json({ error: msg });
      }
    });
  };

  registerLabPost('/api/lab/regression', 'regression', LabRegressionSchema, 45_000);
  registerLabPost('/api/lab/classification', 'classification', LabClassificationSchema, 55_000);
  registerLabPost('/api/lab/imbalanced', 'imbalanced', LabImbalancedSchema, 45_000);
  registerLabPost('/api/lab/clustering', 'clustering', LabClusteringSchema, 45_000);
  registerLabPost('/api/lab/dimred', 'dimred', LabDimRedSchema, 45_000);
  registerLabPost('/api/lab/basket', 'basket', LabBasketSchema, 30_000);
  registerLabPost('/api/lab/anomaly', 'anomaly', LabAnomalySchema, 30_000);

  app.get('/api/lab/registry', async (_req: Request, res: Response) => {
    try {
      const out = await runPythonJson(ML_LAB_SCRIPT, ['registry_list'], {}, 15_000);
      res.json(out);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list saved models.' });
    }
  });

  registerLabPost('/api/lab/registry/save', 'registry_save', LabRegistrySaveSchema, 55_000);

  app.delete('/api/lab/registry/:id', async (req: Request, res: Response) => {
    const versionId = String(req.params.id || '');
    if (!VERSION_ID_RE.test(versionId)) {
      res.status(400).json({ error: 'Invalid model version ID.' });
      return;
    }
    try {
      const out = await runPythonJson(ML_LAB_SCRIPT, ['registry_delete'], { version_id: versionId }, 15_000);
      res.json(out);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Model version not found.' });
    }
  });

  app.get('/api/lab/registry/export', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mirai_model_registry.csv"');
    const child = spawn(PYTHON_EXECUTABLE, [ML_LAB_SCRIPT, 'registry_csv'], {
      cwd: PROJECT_DIR,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 16_000) stderr += chunk.toString('utf-8');
    });
    child.stdout.pipe(res);
    child.on('error', (err: NodeJS.ErrnoException) => {
      if (!res.headersSent) {
        res.removeHeader('Content-Disposition');
        res.status(500).type('application/json').json({ error: formatSpawnError(err) });
      }
    });
    child.on('close', (code) => {
      if (code !== 0 && !res.headersSent) {
        res.removeHeader('Content-Disposition');
        res
          .status(500)
          .type('application/json')
          .json({ error: formatPythonError(stderr, 'Failed to export registry CSV.') });
      }
    });
  });

  app.get('/api/download/models', (_req: Request, res: Response) => {
    const modelsDir = path.resolve(PROJECT_DIR, 'models');
    if (!fs.existsSync(modelsDir)) {
      res.status(404).json({ error: 'Trained models directory not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="MIRAI-Models.zip"');

    const pyModelsZip = [
      'import os, sys, zipfile',
      'proj = sys.argv[1]',
      'buf = sys.stdout.buffer',
      'with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:',
      '    mdir = os.path.join(proj, "models")',
      '    for fn in sorted(os.listdir(mdir)):',
      '        full = os.path.join(mdir, fn)',
      '        if os.path.isfile(full) and not fn.endswith(".pyc"):',
      '            zf.write(full, "models/" + fn)',
      '    for extra in ["outputs/model_metrics.csv", "outputs/ml_lab_metrics.csv", "outputs/training_history.json"]:',
      '        ep = os.path.join(proj, *extra.split("/"))',
      '        if os.path.isfile(ep):',
      '            zf.write(ep, extra)',
      'buf.flush()',
    ].join('\n');

    const child = spawn(PYTHON_EXECUTABLE, ['-c', pyModelsZip, PROJECT_DIR], {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 16_000) stderr += chunk.toString('utf-8');
    });
    child.stdout.pipe(res);
    child.on('error', (err: NodeJS.ErrnoException) => {
      if (!res.headersSent) {
        res.removeHeader('Content-Disposition');
        res.status(500).type('application/json').json({ error: formatSpawnError(err) });
      }
    });
    child.on('close', (code) => {
      if (code !== 0 && !res.headersSent) {
        res.removeHeader('Content-Disposition');
        res
          .status(500)
          .type('application/json')
          .json({ error: formatPythonError(stderr, 'Failed to assemble models archive.') });
      }
    });
  });

  app.get('/api/download/project', (_req: Request, res: Response) => {
    if (!fs.existsSync(PROJECT_DIR)) {
      res.status(404).json({ error: 'SaaS-ForecastAI project directory not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="MIRAI-Full-Source.zip"');

    const pyZip = [
      'import os, sys, zipfile',
      'workspace = sys.argv[1]',
      'skip_dirs = {"node_modules", "dist", ".git", "__pycache__", ".aistudio", ".venv", "venv"}',
      'skip_files = {".env", ".env.local", ".env.production", "bun.lock"}',
      'buf = sys.stdout.buffer',
      'with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:',
      '    for dirpath, dirnames, filenames in os.walk(workspace):',
      '        dirnames[:] = [d for d in sorted(dirnames) if d not in skip_dirs and not d.startswith(".cache")]',
      '        for fn in sorted(filenames):',
      '            if fn in skip_files or fn.endswith(".pyc") or fn.endswith(".log"):',
      '                continue',
      '            full = os.path.join(dirpath, fn)',
      '            rel = os.path.relpath(full, workspace).replace(os.sep, "/")',
      '            zf.write(full, "MIRAI/" + rel)',
      'buf.flush()',
    ].join('\n');

    const child = spawn(PYTHON_EXECUTABLE, ['-c', pyZip, __dirname], {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 16_000) stderr += chunk.toString('utf-8');
    });
    child.stdout.pipe(res);
    child.on('error', (err: NodeJS.ErrnoException) => {
      if (!res.headersSent) {
        res.removeHeader('Content-Disposition');
        res.status(500).type('application/json').json({ error: formatSpawnError(err) });
      }
    });
    child.on('close', (code) => {
      if (code !== 0 && !res.headersSent) {
        res.removeHeader('Content-Disposition');
        res
          .status(500)
          .type('application/json')
          .json({ error: formatPythonError(stderr, 'Failed to assemble project archive.') });
      }
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MIRAI server listening on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
