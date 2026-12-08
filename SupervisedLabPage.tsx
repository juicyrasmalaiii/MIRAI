import { ArrowRight } from 'lucide-react';
import type { PageId } from '../types/analytics';

interface SupervisedLabPageProps {
  onNavigate: (page: PageId) => void;
}

const LAB_MODULES: Array<{
  id: PageId;
  index: string;
  category: string;
  title: string;
  description: string;
  algorithms: string[];
  dataset: string;
  accent: string;
}> = [
  {
    id: 'regression-lab',
    index: '01',
    category: 'Supervised · Continuous Target',
    title: 'Regression Lab',
    description:
      'Train and compare continuous forecasting models on next-month MRR and active users using a leak-free chronological split, residual diagnostics, and feature importances.',
    algorithms: ['Linear Regression', 'Decision Tree Regressor', 'Random Forest Regressor'],
    dataset: 'SaaS Longitudinal Panel (17,075 rows)',
    accent: 'text-[#B5E48C]',
  },
  {
    id: 'classification-lab',
    index: '02',
    category: 'Supervised · Binary Churn Target',
    title: 'Classification Lab',
    description:
      'Benchmark five binary classifiers on next-month churn with ROC/PR curves, confusion matrices, customer-level predictions, and interactive 2D decision boundaries.',
    algorithms: [
      'Logistic Regression',
      'Decision Tree Classifier',
      'Random Forest Classifier',
      'SVM (Linear · RBF · Poly)',
      'K-Nearest Neighbours (KNN)',
    ],
    dataset: 'SaaS Panel + 2D Moons / Circles',
    accent: 'text-[#B8A1E3]',
  },
  {
    id: 'imbalanced-lab',
    index: '03',
    category: 'Supervised · Rare Event Churn (3.7%)',
    title: 'Imbalanced Learning',
    description:
      'Compare unbalanced baseline against class weighting, random oversampling, random undersampling, and mixed numerical/categorical SMOTE fitted strictly on the training split.',
    algorithms: ['Class-Weight Balanced', 'Random Oversampling', 'Random Undersampling', 'SMOTE (Num + Cat)'],
    dataset: 'SaaS Churn Split (Test never resampled)',
    accent: 'text-[#F2A65A]',
  },
  {
    id: 'clustering-lab',
    index: '04',
    category: 'Unsupervised · Behavioral Discovery',
    title: 'Advanced Clustering Lab',
    description:
      'Partition unique customer accounts across five independent clustering families with Euclidean/Manhattan/Cosine comparisons, Elbow WCSS, SciPy dendrograms, and GMM AIC/BIC.',
    algorithms: ['K-Means (k-means++ vs random)', 'K-Medoids (PAM)', 'Agglomerative', 'DBSCAN', 'Gaussian Mixture (GMM)'],
    dataset: 'Latest-Month Unique Accounts (1,083)',
    accent: 'text-[#B5E48C]',
  },
  {
    id: 'dimred-lab',
    index: '05',
    category: 'Unsupervised · Feature Projection',
    title: 'Dimensionality Reduction',
    description:
      'Inspect variance explained, principal component loadings, and 2D behavioral embeddings using PCA and t-SNE with post-analysis color coding only.',
    algorithms: ['Principal Component Analysis (PCA)', 't-SNE (Perplexity Tunable)'],
    dataset: 'Latest-Month Numerical Features',
    accent: 'text-[#B8A1E3]',
  },
  {
    id: 'basket-lab',
    index: '06',
    category: 'Association Rule Mining · Separate Domain',
    title: 'Market Basket Analysis',
    description:
      'Run genuine mlxtend Apriori and FP-Growth mining on a dedicated synthetic grocery transaction dataset with support, confidence, lift, and network visualization.',
    algorithms: ['Apriori (mlxtend)', 'FP-Growth (mlxtend)', 'Association Rules'],
    dataset: 'Synthetic Grocery Baskets (2,400 txns)',
    accent: 'text-[#F2A65A]',
  },
  {
    id: 'anomaly-lab',
    index: '07',
    category: 'Unsupervised · Outlier Detection',
    title: 'Anomaly Detection',
    description:
      'Surface statistically unusual customer revenue and usage patterns with three independent detectors, consensus overlap, score histograms, and CSV exports.',
    algorithms: ['Local Outlier Factor (LOF)', 'k-NN Distance', 'Mahalanobis Distance'],
    dataset: 'Latest-Month Unique Accounts',
    accent: 'text-[#F2A65A]',
  },
  {
    id: 'model-comparison',
    index: '08',
    category: 'MLOps · Experiment Registry',
    title: 'Model Comparison & Registry',
    description:
      'Run cross-validated multi-algorithm benchmarks, save versioned scikit-learn 1.6.1 .joblib pipelines with timestamps, inspect overfitting gaps, and export evaluation CSVs.',
    algorithms: ['K-Fold / Stratified CV', 'Versioned .joblib Registry', 'CSV Audit Export'],
    dataset: 'SaaS Longitudinal Panel',
    accent: 'text-[#B5E48C]',
  },
];

export function SupervisedLabPage({ onNavigate }: SupervisedLabPageProps) {
  return (
    <div className="space-y-8">
      <header className="border-b border-[#30332E] pb-7">
        <p className="text-xs text-[#9B9D95]">
          B.Tech CSE (AI &amp; ML) Practical Suite · Live Python scikit-learn 1.6.1 + SciPy + mlxtend
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#F2F0E8] sm:text-4xl">
          Machine Learning Lab Hub
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#9B9D95]">
          Every laboratory below executes real Python code on demand via the Express API — zero hardcoded metrics or
          static mock outputs. Select any module to configure hyperparameters, inspect evaluation curves, and link
          theory directly to SaaS forecasting and churn decisions.
        </p>
      </header>

      <section className="grid grid-cols-2 gap-6 border-b border-[#30332E] pb-7 lg:grid-cols-4">
        <div>
          <p className="text-xs text-[#9B9D95]">Implemented Algorithms</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#B5E48C]">21</p>
          <p className="mt-0.5 text-xs text-[#6F726B]">Across 6 ML families</p>
        </div>
        <div>
          <p className="text-xs text-[#9B9D95]">Interactive Labs</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#F2F0E8]">8</p>
          <p className="mt-0.5 text-xs text-[#6F726B]">Live stdin/stdout Python CLI</p>
        </div>
        <div>
          <p className="text-xs text-[#9B9D95]">Leakage Protection</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#B8A1E3]">100%</p>
          <p className="mt-0.5 text-xs text-[#6F726B]">In-pipeline scaling &amp; train-only SMOTE</p>
        </div>
        <div>
          <p className="text-xs text-[#9B9D95]">Runtime Pin</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#F2A65A]">1.6.1</p>
          <p className="mt-0.5 text-xs text-[#6F726B]">scikit-learn · mlxtend 0.23.4</p>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {LAB_MODULES.map((mod) => (
          <button
            key={mod.id}
            type="button"
            onClick={() => onNavigate(mod.id)}
            className="editorial-panel editorial-panel-hover group flex flex-col justify-between p-6 text-left"
          >
            <div>
              <div className="flex items-center justify-between text-xs text-[#9B9D95]">
                <span>
                  <span className={`font-mono font-semibold ${mod.accent}`}>{mod.index}.</span> {mod.category}
                </span>
                <ArrowRight className="h-4 w-4 text-[#6F726B] transition-transform duration-150 group-hover:translate-x-1 group-hover:text-[#F2F0E8]" />
              </div>
              <h2 className="mt-2.5 text-xl font-semibold text-[#F2F0E8]">{mod.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[#9B9D95]">{mod.description}</p>
            </div>

            <div className="mt-5 border-t border-[#30332E] pt-3.5 text-xs text-[#9B9D95]">
              <p className="text-[#F2F0E8]/90">{mod.algorithms.join(' · ')}</p>
              <p className="mt-1 text-[11px] text-[#6F726B]">Dataset: {mod.dataset}</p>
            </div>
          </button>
        ))}
      </section>
    </div>
  );
}
