import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Download,
  Search,
} from 'lucide-react';
import type { DashboardSummary, ExplorerCustomerRow, ToastMessage } from '../types/analytics';
import { formatCurrency, formatNumber } from '../utils/format';

interface CustomerExplorerPageProps {
  data: DashboardSummary;
  onInspectCustomer: (customerId: string) => void;
  onNotify: (text: string, tone?: ToastMessage['tone']) => void;
}

type SortKey = 'customer_id' | 'mrr' | 'mau' | 'feature_usage' | 'tenure' | 'churn_probability';
type SortDir = 'asc' | 'desc';

const PAGE_SIZE = 20;

export function CustomerExplorerPage({
  data,
  onInspectCustomer,
  onNotify,
}: CustomerExplorerPageProps) {
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('All');
  const [segmentFilter, setSegmentFilter] = useState('All');
  const [riskFilter, setRiskFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Churned'>('All');
  const [sortKey, setSortKey] = useState<SortKey>('churn_probability');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);

  const segmentOptions = useMemo(
    () => ['All', ...Array.from(new Set(data.explorer_sample.map((r) => r.segment))).sort()],
    [data.explorer_sample],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.explorer_sample.filter((r) => {
      if (planFilter !== 'All' && r.plan !== planFilter) return false;
      if (segmentFilter !== 'All' && r.segment !== segmentFilter) return false;
      if (riskFilter !== 'All' && r.risk_tier !== riskFilter) return false;
      if (statusFilter !== 'All' && r.churn_status !== statusFilter) return false;
      if (
        q &&
        !r.customer_id.toLowerCase().includes(q) &&
        !r.plan.toLowerCase().includes(q) &&
        !r.segment.toLowerCase().includes(q) &&
        !r.channel.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [data.explorer_sample, search, planFilter, segmentFilter, riskFilter, statusFilter]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a: ExplorerCustomerRow, b: ExplorerCustomerRow) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortDir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
    return copy;
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = sorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'customer_id' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const resetFilters = () => {
    setSearch('');
    setPlanFilter('All');
    setSegmentFilter('All');
    setRiskFilter('All');
    setStatusFilter('All');
    setPage(1);
  };

  const exportFilteredCsv = () => {
    const headers = [
      'customer_id',
      'plan',
      'channel',
      'segment',
      'churn_status',
      'mrr',
      'predicted_revenue_rf',
      'mau',
      'feature_usage',
      'tenure_months',
      'support_tickets',
      'churn_probability_pct',
      'risk_tier',
    ];
    const lines = [
      headers.join(','),
      ...sorted.map((r) =>
        [
          r.customer_id,
          r.plan,
          `"${r.channel}"`,
          `"${r.segment}"`,
          r.churn_status,
          r.mrr.toFixed(2),
          r.predicted_revenue_rf.toFixed(2),
          r.mau,
          r.feature_usage.toFixed(1),
          r.tenure,
          r.support_tickets,
          r.churn_probability.toFixed(2),
          r.risk_tier,
        ].join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mirai_customers_${sorted.length}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${sorted.length} customer records to CSV.`, 'emerald');
  };

  const totalFilteredMrr = useMemo(() => sorted.reduce((acc, r) => acc + r.mrr, 0), [sorted]);
  const highRiskCount = useMemo(() => sorted.filter((r) => r.risk_tier === 'High').length, [sorted]);
  const avgProb = useMemo(
    () => (sorted.length ? sorted.reduce((acc, r) => acc + r.churn_probability, 0) / sorted.length : 0),
    [sorted],
  );

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-45" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="ml-1 inline h-3 w-3 text-[#3F6212] dark:text-[#D6F379]" />
    ) : (
      <ArrowDown className="ml-1 inline h-3 w-3 text-[#3F6212] dark:text-[#D6F379]" />
    );
  };

  const hasFilters =
    search.trim() !== '' ||
    planFilter !== 'All' ||
    segmentFilter !== 'All' ||
    riskFilter !== 'All' ||
    statusFilter !== 'All';

  return (
    <div className="space-y-7">
      <header className="flex flex-col justify-between gap-4 border-b border-[#D8DBD2] pb-6 dark:border-[#343A31] sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#585C52] dark:text-[#9A9D93]">
            Business Intelligence · Real Longitudinal Account Sample ({formatNumber(data.explorer_sample.length)} accounts)
          </p>
          <h1 className="mt-1.5 text-3xl font-semibold tracking-tight text-[#161814] dark:text-[#F1F0E9] sm:text-4xl">
            Customer Explorer
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#585C52] dark:text-[#9A9D93]">
            Search, filter, and sort customer accounts across MRR, product usage, ML churn probability, and K-Means
            segment. Click any row to open the full longitudinal customer profile.
          </p>
        </div>
        <button
          type="button"
          onClick={exportFilteredCsv}
          disabled={sorted.length === 0}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D8DBD2] bg-white px-4 py-2 text-xs font-medium text-[#161814] whitespace-nowrap shrink-0 transition-colors hover:border-[#3F6212]/50 disabled:opacity-50 dark:border-[#343A31] dark:bg-[#191C18] dark:text-[#F1F0E9] dark:hover:border-[#D6F379]/60"
        >
          <Download className="h-3.5 w-3.5 text-[#585C52] dark:text-[#9A9D93]" />
          <span>Export CSV ({sorted.length})</span>
        </button>
      </header>

      {/* Summary Strip */}
      <section className="grid grid-cols-2 gap-6 border-b border-[#D8DBD2] pb-6 dark:border-[#343A31] lg:grid-cols-4">
        <div>
          <p className="text-xs text-[#585C52] dark:text-[#9A9D93]">Matching Accounts</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#161814] dark:text-[#F1F0E9]">
            {formatNumber(sorted.length)}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#585C52] dark:text-[#9A9D93]">Combined MRR</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#3F6212] dark:text-[#D6F379]">
            {formatCurrency(totalFilteredMrr, 0)}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#585C52] dark:text-[#9A9D93]">Avg Churn Probability</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B45309] dark:text-[#F1A66A]">
            {avgProb.toFixed(1)}%
          </p>
        </div>
        <div>
          <p className="text-xs text-[#585C52] dark:text-[#9A9D93]">High-Risk Accounts</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#BE123C] dark:text-[#E47D83]">
            {formatNumber(highRiskCount)}
          </p>
        </div>
      </section>

      {/* Filters */}
      <section className="editorial-panel p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#585C52] dark:text-[#9A9D93]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search ID, plan, channel, or segment..."
              className="w-full rounded-lg border border-[#D8DBD2] bg-[#F6F6F2] py-2 pr-3 pl-9 text-xs text-[#161814] placeholder-[#787C71] outline-none focus:border-[#3F6212] dark:border-[#343A31] dark:bg-[#10120F] dark:text-[#F1F0E9] dark:placeholder-[#6E7268] dark:focus:border-[#D6F379]"
            />
          </div>

          <select
            aria-label="Filter by plan"
            value={planFilter}
            onChange={(e) => {
              setPlanFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#D8DBD2] bg-[#F6F6F2] px-3 py-2 text-xs text-[#161814] dark:border-[#343A31] dark:bg-[#10120F] dark:text-[#F1F0E9]"
          >
            {['All', 'Starter', 'Growth', 'Business', 'Enterprise'].map((p) => (
              <option key={p} value={p}>
                Plan: {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by segment"
            value={segmentFilter}
            onChange={(e) => {
              setSegmentFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#D8DBD2] bg-[#F6F6F2] px-3 py-2 text-xs text-[#161814] dark:border-[#343A31] dark:bg-[#10120F] dark:text-[#F1F0E9]"
          >
            {segmentOptions.map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'Segment: All' : s.replace(' Customers', '')}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by risk tier"
            value={riskFilter}
            onChange={(e) => {
              setRiskFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#D8DBD2] bg-[#F6F6F2] px-3 py-2 text-xs text-[#161814] dark:border-[#343A31] dark:bg-[#10120F] dark:text-[#F1F0E9]"
          >
            {['All', 'High', 'Medium', 'Low'].map((r) => (
              <option key={r} value={r}>
                Risk: {r}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'All' | 'Active' | 'Churned');
              setPage(1);
            }}
            className="rounded-lg border border-[#D8DBD2] bg-[#F6F6F2] px-3 py-2 text-xs text-[#161814] dark:border-[#343A31] dark:bg-[#10120F] dark:text-[#F1F0E9]"
          >
            <option value="All">Status: All</option>
            <option value="Active">Active</option>
            <option value="Churned">Churned</option>
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg px-2.5 py-2 text-xs font-medium text-[#585C52] hover:text-[#161814] dark:text-[#9A9D93] dark:hover:text-[#F1F0E9]"
            >
              Reset
            </button>
          )}
        </div>
      </section>

      {/* Table */}
      <section className="editorial-panel overflow-x-auto">
        {pageRows.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm font-medium text-[#161814] dark:text-[#F1F0E9]">No matching customers</p>
            <p className="mt-1 text-xs text-[#585C52] dark:text-[#9A9D93]">
              Try adjusting your search query or clearing active filters.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 rounded-lg bg-[#D6F379] px-4 py-2 text-xs font-semibold text-[#10120F]"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="border-b border-[#D8DBD2] text-[#585C52] dark:border-[#343A31] dark:text-[#9A9D93]">
              <tr>
                <th className="px-4 py-3 font-medium">
                  <button type="button" onClick={() => toggleSort('customer_id')} className="hover:text-[#161814] dark:hover:text-[#F1F0E9]">
                    Customer ID <SortIcon col="customer_id" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium">Subscription</th>
                <th className="px-4 py-3 text-right font-medium">
                  <button type="button" onClick={() => toggleSort('mrr')} className="hover:text-[#161814] dark:hover:text-[#F1F0E9]">
                    Monthly Revenue <SortIcon col="mrr" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <button type="button" onClick={() => toggleSort('mau')} className="hover:text-[#161814] dark:hover:text-[#F1F0E9]">
                    Usage (MAU) <SortIcon col="mau" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <button type="button" onClick={() => toggleSort('feature_usage')} className="hover:text-[#161814] dark:hover:text-[#F1F0E9]">
                    Adoption <SortIcon col="feature_usage" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <button type="button" onClick={() => toggleSort('tenure')} className="hover:text-[#161814] dark:hover:text-[#F1F0E9]">
                    Tenure <SortIcon col="tenure" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-medium">
                  <button type="button" onClick={() => toggleSort('churn_probability')} className="hover:text-[#161814] dark:hover:text-[#F1F0E9]">
                    Churn Prob <SortIcon col="churn_probability" />
                  </button>
                </th>
                <th className="px-4 py-3 font-medium">Segment</th>
                <th className="px-4 py-3 text-right font-medium">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8DBD2]/70 font-mono tabular-nums dark:divide-[#343A31]/70">
              {pageRows.map((row) => {
                const riskTone =
                  row.risk_tier === 'High'
                    ? 'text-[#BE123C] dark:text-[#E47D83]'
                    : row.risk_tier === 'Medium'
                      ? 'text-[#B45309] dark:text-[#F1A66A]'
                      : 'text-[#0F766E] dark:text-[#79C9B0]';
                return (
                  <tr
                    key={`${row.customer_id}-${row.record_month}`}
                    onClick={() => onInspectCustomer(row.customer_id)}
                    className="group cursor-pointer transition-colors hover:bg-[#F0F1EC] dark:hover:bg-[#22261F]"
                  >
                    <td className="px-4 py-3 font-medium text-[#161814] dark:text-[#F1F0E9]">
                      {row.customer_id}
                      <span className="ml-2 font-sans text-[11px] font-normal text-[#787C71] dark:text-[#6E7268]">
                        {row.churn_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-sans text-[#161814] dark:text-[#F1F0E9]">
                      {row.plan}
                      <span className="block text-[11px] text-[#585C52] dark:text-[#9A9D93]">{row.channel}</span>
                    </td>
                    <td className="px-4 py-3 text-right text-[#161814] dark:text-[#F1F0E9]">
                      {formatCurrency(row.mrr, 0)}
                      <span className="block text-[10px] text-[#585C52] dark:text-[#9A9D93]">
                        RF next: {formatCurrency(row.predicted_revenue_rf, 0)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-[#161814] dark:text-[#F1F0E9]">{row.mau}</td>
                    <td className="px-4 py-3 text-right text-[#585C52] dark:text-[#9A9D93]">
                      {row.feature_usage.toFixed(0)}%
                    </td>
                    <td className="px-4 py-3 text-right text-[#585C52] dark:text-[#9A9D93]">{row.tenure}m</td>
                    <td className={`px-4 py-3 text-right font-semibold ${riskTone}`}>
                      {row.churn_probability.toFixed(1)}%
                      <span className="block font-sans text-[10px] font-normal">{row.risk_tier}</span>
                    </td>
                    <td className="px-4 py-3 font-sans text-[#585C52] dark:text-[#9A9D93]">
                      {row.segment.replace(' Customers', '')}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex items-center gap-1 font-sans text-[11px] font-medium text-[#3F6212] opacity-80 group-hover:opacity-100 dark:text-[#D6F379]">
                        Open <ArrowUpRight className="h-3 w-3" />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {sorted.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-[#D8DBD2] px-4 py-3 text-xs text-[#585C52] dark:border-[#343A31] dark:text-[#9A9D93]">
            <span>
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, sorted.length)} of{' '}
              {sorted.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-[#D8DBD2] px-2.5 py-1 hover:bg-[#F0F1EC] disabled:opacity-40 dark:border-[#343A31] dark:hover:bg-[#22261F]"
              >
                Prev
              </button>
              <span className="font-mono tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-md border border-[#D8DBD2] px-2.5 py-1 hover:bg-[#F0F1EC] disabled:opacity-40 dark:border-[#343A31] dark:hover:bg-[#22261F]"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
