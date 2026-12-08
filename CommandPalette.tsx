import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Download,
  Moon,
  Search,
  Sun,
  UserRound,
  X,
} from 'lucide-react';
import type { DateRangeKey, ExplorerCustomerRow, PageId } from '../types/analytics';
import { formatCurrency } from '../utils/format';

export interface PaletteNavItem {
  id: PageId;
  label: string;
  group: string;
  keywords?: string;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  navItems: PaletteNavItem[];
  customers: ExplorerCustomerRow[];
  theme: 'dark' | 'light';
  onSelectPage: (id: PageId) => void;
  onInspectCustomer: (customerId: string) => void;
  onToggleTheme: () => void;
  onSetDateRange: (range: DateRangeKey) => void;
}

interface PaletteEntry {
  key: string;
  section: string;
  title: string;
  subtitle: string;
  kind: 'page' | 'customer' | 'action';
  action: () => void;
}

export function CommandPalette({
  open,
  onClose,
  navItems,
  customers,
  theme,
  onSelectPage,
  onInspectCustomer,
  onToggleTheme,
  onSetDateRange,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const out: PaletteEntry[] = [];

    // Pages
    for (const item of navItems) {
      const hay = `${item.label} ${item.group} ${item.keywords ?? ''}`.toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          key: `page-${item.id}`,
          section: 'Pages',
          title: item.label,
          subtitle: item.group,
          kind: 'page',
          action: () => {
            onSelectPage(item.id);
            onClose();
          },
        });
      }
    }

    // Matching real customers (top 6 when searching, top 3 when empty)
    const custMatches = customers
      .filter((c) => {
        if (!q) return true;
        return (
          c.customer_id.toLowerCase().includes(q) ||
          c.plan.toLowerCase().includes(q) ||
          c.segment.toLowerCase().includes(q) ||
          c.risk_tier.toLowerCase().includes(q)
        );
      })
      .slice(0, q ? 6 : 3);

    for (const c of custMatches) {
      out.push({
        key: `cust-${c.customer_id}`,
        section: 'Customers',
        title: `${c.customer_id} · ${c.plan}`,
        subtitle: `${formatCurrency(c.mrr, 0)} MRR · ${c.churn_probability.toFixed(1)}% churn risk · ${c.segment}`,
        kind: 'customer',
        action: () => {
          onInspectCustomer(c.customer_id);
          onClose();
        },
      });
    }

    // Quick Actions
    const quickActions: Array<{ id: string; title: string; subtitle: string; keywords: string; run: () => void }> = [
      {
        id: 'theme',
        title: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        subtitle: 'Toggle application appearance',
        keywords: 'theme dark light appearance color mode',
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: 'range-all',
        title: 'Date Range: All 24 Months',
        subtitle: 'Show full 2025–2026 longitudinal window',
        keywords: 'date range filter all 24m',
        run: () => {
          onSetDateRange('all');
          onClose();
        },
      },
      {
        id: 'range-12m',
        title: 'Date Range: Trailing 12 Months',
        subtitle: 'Filter overview charts to last 12 months',
        keywords: 'date range filter 12m year',
        run: () => {
          onSetDateRange('12m');
          onClose();
        },
      },
      {
        id: 'range-6m',
        title: 'Date Range: Trailing 6 Months',
        subtitle: 'Filter overview charts to last 6 months',
        keywords: 'date range filter 6m half',
        run: () => {
          onSetDateRange('6m');
          onClose();
        },
      },
      {
        id: 'dl-project',
        title: 'Download Full-Stack Source + Models ZIP',
        subtitle: 'GET /api/download/project',
        keywords: 'download zip export code github archive',
        run: () => {
          const a = document.createElement('a');
          a.href = '/api/download/project';
          a.download = 'MIRAI-Full-Source.zip';
          a.click();
          onClose();
        },
      },
      {
        id: 'dl-notebook',
        title: 'Download Jupyter Notebook (.ipynb)',
        subtitle: 'GET /api/download/notebook',
        keywords: 'download jupyter notebook ipynb colab',
        run: () => {
          const a = document.createElement('a');
          a.href = '/api/download/notebook';
          a.download = 'MIRAI_ML_Pipeline.ipynb';
          a.click();
          onClose();
        },
      },
    ];

    for (const act of quickActions) {
      if (!q || `${act.title} ${act.subtitle} ${act.keywords}`.toLowerCase().includes(q)) {
        out.push({
          key: `act-${act.id}`,
          section: 'Quick Actions',
          title: act.title,
          subtitle: act.subtitle,
          kind: 'action',
          action: act.run,
        });
      }
    }

    return out.slice(0, 14);
  }, [query, navItems, customers, theme, onSelectPage, onInspectCustomer, onToggleTheme, onSetDateRange, onClose]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => (entries.length ? (i + 1) % entries.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => (entries.length ? (i - 1 + entries.length) % entries.length : 0));
      } else if (e.key === 'Enter' && entries[selectedIdx]) {
        e.preventDefault();
        entries[selectedIdx].action();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, entries, selectedIdx, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command palette">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            aria-hidden="true"
          />

          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-xl border border-[#D8DBD2] bg-white shadow-2xl dark:border-[#343A31] dark:bg-[#191C18]"
          >
            <div className="flex items-center gap-3 border-b border-[#D8DBD2] px-4 py-3 dark:border-[#343A31]">
              <Search className="h-4 w-4 shrink-0 text-[#585C52] dark:text-[#9A9D93]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to a page, customer ID (e.g. ACC-0042), or action..."
                className="w-full bg-transparent text-sm text-[#161814] placeholder-[#787C71] outline-none dark:text-[#F1F0E9] dark:placeholder-[#6E7268]"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close command palette"
                className="rounded p-1 text-[#585C52] hover:bg-[#E7E9E1] hover:text-[#161814] dark:text-[#9A9D93] dark:hover:bg-[#22261F] dark:hover:text-[#F1F0E9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[380px] overflow-y-auto p-2">
              {entries.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#585C52] dark:text-[#9A9D93]">
                  No matching pages, customers, or actions for &ldquo;{query}&rdquo;.
                </p>
              ) : (
                entries.map((entry, idx) => {
                  const active = idx === selectedIdx;
                  const showHeader = idx === 0 || entries[idx - 1].section !== entry.section;
                  return (
                    <div key={entry.key}>
                      {showHeader && (
                        <p className="px-3 pt-2.5 pb-1 text-[11px] font-medium text-[#787C71] dark:text-[#6E7268]">
                          {entry.section}
                        </p>
                      )}
                      <button
                        type="button"
                        onMouseEnter={() => setSelectedIdx(idx)}
                        onClick={entry.action}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                          active
                            ? 'bg-[#D6F379]/22 text-[#161814] dark:bg-[#22261F] dark:text-[#F1F0E9]'
                            : 'text-[#161814] dark:text-[#F1F0E9]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {entry.kind === 'customer' ? (
                            <UserRound className="h-3.5 w-3.5 shrink-0 text-[#6D4CC2] dark:text-[#B9A1F5]" />
                          ) : entry.key === 'act-theme' ? (
                            theme === 'dark' ? (
                              <Sun className="h-3.5 w-3.5 shrink-0 text-[#F1A66A]" />
                            ) : (
                              <Moon className="h-3.5 w-3.5 shrink-0 text-[#6D4CC2]" />
                            )
                          ) : entry.key.startsWith('act-dl') ? (
                            <Download className="h-3.5 w-3.5 shrink-0 text-[#0F766E] dark:text-[#79C9B0]" />
                          ) : (
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#3F6212] dark:text-[#D6F379]" />
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium">{entry.title}</p>
                            <p className="truncate text-[11px] text-[#585C52] dark:text-[#9A9D93]">{entry.subtitle}</p>
                          </div>
                        </div>
                        {active && (
                          <span className="shrink-0 font-mono text-[10px] text-[#585C52] dark:text-[#9A9D93]">
                            Enter ↵
                          </span>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[#D8DBD2] bg-[#F0F1EC] px-4 py-2 text-[11px] text-[#585C52] dark:border-[#343A31] dark:bg-[#10120F] dark:text-[#6E7268]">
              <span>Navigate with ↑ ↓ · Select with Enter</span>
              <span className="font-mono">Esc to close</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
