import { useEffect, useState } from 'react';
import { Download, Moon, RotateCcw, Sun } from 'lucide-react';
import type { DashboardSummary, DateRangeKey, ToastMessage } from '../types/analytics';
import { ConfirmDialog } from './ConfirmDialog';

interface SettingsPageProps {
  data: DashboardSummary;
  theme: 'dark' | 'light';
  onSetTheme: (theme: 'dark' | 'light') => void;
  defaultRange: DateRangeKey;
  onSetDefaultRange: (range: DateRangeKey) => void;
  onResetPreferences: () => void;
  onNotify: (text: string, tone?: ToastMessage['tone']) => void;
}

interface HealthResponse {
  status: string;
  datasetReady?: boolean;
  modelsReady?: boolean;
  summaryReady?: boolean;
}

export function SettingsPage({
  data,
  theme,
  onSetTheme,
  defaultRange,
  onSetDefaultRange,
  onResetPreferences,
  onNotify,
}: SettingsPageProps) {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: HealthResponse | null) => setHealth(json))
      .catch(() => setHealth(null));
  }, []);

  const metaWithRuntime = data.meta as unknown as {
    runtime_versions?: Record<string, string>;
    training_duration_sec?: number;
  };
  const rt = metaWithRuntime.runtime_versions;

  return (
    <div className="space-y-8">
      <header className="border-b border-[#D8DBD2] pb-6 dark:border-[#343A31]">
        <p className="text-xs text-[#585C52] dark:text-[#9A9D93]">System · Workspace Preferences &amp; Runtime Info</p>
        <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-[#161814] dark:text-[#F1F0E9] sm:text-4xl">
          Settings
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[#585C52] dark:text-[#9A9D93]">
          Configure appearance, default analytics window, and inspect live backend health and pinned Python ML
          runtime versions.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Appearance */}
        <section className="editorial-panel p-6">
          <h2 className="text-base font-semibold text-[#161814] dark:text-[#F1F0E9]">Appearance</h2>
          <p className="mt-1 text-xs text-[#585C52] dark:text-[#9A9D93]">
            Switch between the default dark editorial theme (#10120F) and the warm alabaster light theme.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                onSetTheme('dark');
                onNotify('Switched to Dark theme.', 'emerald');
              }}
              className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-xs font-medium transition-colors ${
                theme === 'dark'
                  ? 'border-[#D6F379] bg-[#22261F] text-[#D6F379]'
                  : 'border-[#D8DBD2] bg-[#F6F6F2] text-[#161814] hover:border-[#BFC4B6] dark:border-[#343A31] dark:bg-[#10120F] dark:text-[#9A9D93]'
              }`}
            >
              <Moon className="h-4 w-4" />
              <span>Dark (Default)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onSetTheme('light');
                onNotify('Switched to Light theme.', 'emerald');
              }}
              className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-xs font-medium transition-colors ${
                theme === 'light'
                  ? 'border-[#3F6212] bg-[#D6F379]/25 text-[#161814]'
                  : 'border-[#D8DBD2] bg-[#F6F6F2] text-[#585C52] hover:text-[#161814] dark:border-[#343A31] dark:bg-[#10120F] dark:text-[#9A9D93]'
              }`}
            >
              <Sun className="h-4 w-4" />
              <span>Light</span>
            </button>
          </div>
        </section>

        {/* Default Date Window */}
        <section className="editorial-panel p-6">
          <h2 className="text-base font-semibold text-[#161814] dark:text-[#F1F0E9]">Default Date Range</h2>
          <p className="mt-1 text-xs text-[#585C52] dark:text-[#9A9D93]">
            Saved locally in your browser and applied to overview charts on startup.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {(
              [
                ['all', 'All 24M'],
                ['12m', 'Last 12M'],
                ['6m', 'Last 6M'],
                ['2026', '2026'],
                ['2025', '2025'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  onSetDefaultRange(key);
                  onNotify(`Default window set to ${label}.`, 'emerald');
                }}
                className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                  defaultRange === key
                    ? 'border-[#3F6212] bg-[#D6F379] text-[#10120F] dark:border-[#D6F379]'
                    : 'border-[#D8DBD2] bg-transparent text-[#585C52] hover:text-[#161814] dark:border-[#343A31] dark:text-[#9A9D93] dark:hover:text-[#F1F0E9]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Live Backend & Pinned Runtime */}
      <section className="editorial-panel p-6">
        <h2 className="text-base font-semibold text-[#161814] dark:text-[#F1F0E9]">
          Backend &amp; Pinned ML Runtime
        </h2>
        <p className="mt-1 text-xs text-[#585C52] dark:text-[#9A9D93]">
          Live diagnostics from <span className="font-mono">GET /api/health</span> and serialized{' '}
          <span className="font-mono">dashboard_summary.json</span> metadata.
        </p>

        <div className="mt-5 grid grid-cols-2 gap-4 text-xs sm:grid-cols-3 lg:grid-cols-6">
          <div className="editorial-card p-3.5">
            <p className="text-[#585C52] dark:text-[#9A9D93]">API Status</p>
            <p className="mt-1 font-mono font-semibold text-[#0F766E] dark:text-[#79C9B0]">
              {health?.status === 'ok' ? 'Connected' : 'Checking'}
            </p>
          </div>
          <div className="editorial-card p-3.5">
            <p className="text-[#585C52] dark:text-[#9A9D93]">Python</p>
            <p className="mt-1 font-mono font-semibold text-[#161814] dark:text-[#F1F0E9]">
              {rt?.python ?? '3.11.2'}
            </p>
          </div>
          <div className="editorial-card p-3.5">
            <p className="text-[#585C52] dark:text-[#9A9D93]">scikit-learn</p>
            <p className="mt-1 font-mono font-semibold text-[#3F6212] dark:text-[#D6F379]">
              {rt?.scikit_learn ?? '1.6.1'}
            </p>
          </div>
          <div className="editorial-card p-3.5">
            <p className="text-[#585C52] dark:text-[#9A9D93]">NumPy</p>
            <p className="mt-1 font-mono font-semibold text-[#161814] dark:text-[#F1F0E9]">
              {rt?.numpy ?? '1.26.4'}
            </p>
          </div>
          <div className="editorial-card p-3.5">
            <p className="text-[#585C52] dark:text-[#9A9D93]">Pandas</p>
            <p className="mt-1 font-mono font-semibold text-[#161814] dark:text-[#F1F0E9]">
              {rt?.pandas ?? '2.2.3'}
            </p>
          </div>
          <div className="editorial-card p-3.5">
            <p className="text-[#585C52] dark:text-[#9A9D93]">Dataset Rows</p>
            <p className="mt-1 font-mono font-semibold text-[#161814] dark:text-[#F1F0E9]">
              {data.meta.total_records.toLocaleString()}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#D8DBD2] pt-4 text-xs dark:border-[#343A31]">
          <a
            href="/api/download/project"
            download="MIRAI-Full-Source.zip"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DBD2] px-3 py-1.5 font-medium text-[#161814] hover:border-[#3F6212]/60 dark:border-[#343A31] dark:text-[#F1F0E9] dark:hover:border-[#D6F379]/60"
          >
            <Download className="h-3.5 w-3.5" /> Project ZIP
          </a>
          <a
            href="/api/download/models"
            download="MIRAI-Models.zip"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DBD2] px-3 py-1.5 font-medium text-[#161814] hover:border-[#3F6212]/60 dark:border-[#343A31] dark:text-[#F1F0E9] dark:hover:border-[#D6F379]/60"
          >
            <Download className="h-3.5 w-3.5" /> Models ZIP
          </a>
          <a
            href="/api/download/notebook"
            download="MIRAI_ML_Pipeline.ipynb"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DBD2] px-3 py-1.5 font-medium text-[#161814] hover:border-[#3F6212]/60 dark:border-[#343A31] dark:text-[#F1F0E9] dark:hover:border-[#D6F379]/60"
          >
            <Download className="h-3.5 w-3.5" /> Jupyter Notebook
          </a>
        </div>
      </section>

      {/* Keyboard Shortcuts & Reset */}
      <section className="editorial-panel flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-[#161814] dark:text-[#F1F0E9]">Reset Local Preferences</h2>
          <p className="mt-1 text-xs text-[#585C52] dark:text-[#9A9D93]">
            Restores Dark theme, All 24M date range, and expanded sidebar state. Does not affect trained Python models.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E47D83]/60 px-4 py-2 text-xs font-medium text-[#BE123C] whitespace-nowrap shrink-0 transition-colors hover:bg-[#E47D83]/10 dark:text-[#E47D83]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset Preferences</span>
        </button>
      </section>

      <ConfirmDialog
        open={confirmOpen}
        title="Reset workspace preferences?"
        description="This will restore the default dark editorial theme (#10120F), clear your saved date range filter, and re-expand the sidebar. Your backend dataset and saved model versions remain untouched."
        confirmLabel="Reset"
        tone="danger"
        onConfirm={() => {
          setConfirmOpen(false);
          onResetPreferences();
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
