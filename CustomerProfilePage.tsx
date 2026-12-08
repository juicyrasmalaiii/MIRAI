import { useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardSummary, PredictionResponse } from '../types/analytics';
import {
  RISK_COLOR_MAP,
  SEGMENT_COLOR_MAP,
  TOOLTIP_CONTENT_STYLE,
  formatCurrency,
  formatMonthShort,
} from '../utils/format';

interface CustomerProfilePageProps {
  data: DashboardSummary;
  selectedCustomerId: string | null;
  onSelectCustomer: (id: string) => void;
  onNotify: (text: string, tone?: 'emerald' | 'violet' | 'orange') => void;
}

export function CustomerProfilePage({
  data,
  selectedCustomerId,
  onSelectCustomer,
  onNotify,
}: CustomerProfilePageProps) {
  const [search, setSearch] = useState('');
  const [liveResult, setLiveResult] = useState<PredictionResponse | null>(null);
  const [scoring, setScoring] = useState(false);

  const matchingList = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.explorer_sample.slice(0, 60);
    return data.explorer_sample
      .filter(
        (r) =>
          r.customer_id.toLowerCase().includes(q) ||
          r.plan.toLowerCase().includes(q) ||
          r.segment.toLowerCase().includes(q),
      )
      .slice(0, 60);
  }, [data.explorer_sample, search]);

  const customer = useMemo(() => {
    if (selectedCustomerId) {
      const found = data.explorer_sample.find((r) => r.customer_id === selectedCustomerId);
      if (found) return found;
    }
    return data.explorer_sample[0];
  }, [data.explorer_sample, selectedCustomerId]);

  const historySeries = useMemo(() => {
    if (!customer) return [];
    const hist = customer.revenue_history.length ? customer.revenue_history : [customer.mrr];
    const pts = hist.map((val, idx) => ({
      label: idx === hist.length - 1 ? 'Current' : `T-${hist.length - 1 - idx}`,
      actual: val,
      predicted: idx === hist.length - 1 ? val : (null as number | null),
    }));
    const nextPred =
      liveResult && liveResult.input.monthly_recurring_revenue === customer.mrr
        ? liveResult.predictions.next_month_revenue_rf
        : customer.predicted_revenue_rf;
    pts.push({ label: 'Next (ML)', actual: null as unknown as number, predicted: nextPred });
    return pts;
  }, [customer, liveResult]);

  async function rescoreLive() {
    if (!customer) return;
    setScoring(true);
    try {
      const res = await fetch('/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription_plan: customer.plan,
          monthly_subscription_fee: customer.fee,
          monthly_recurring_revenue: customer.mrr,
          customer_age: customer.age,
          subscription_duration: customer.tenure,
          monthly_active_users: customer.mau,
          login_frequency: customer.login_frequency,
          avg_session_duration: customer.session_duration,
          feature_usage: customer.feature_usage,
          support_tickets: customer.support_tickets,
          acquisition_channel: customer.channel,
          churn_status: customer.churn_status,
        }),
      });
      if (!res.ok) throw new Error('Live scoring failed.');
      const json = (await res.json()) as PredictionResponse;
      setLiveResult(json);
      onNotify(`Re-scored ${customer.customer_id} via scikit-learn .joblib`, 'emerald');
    } catch {
      onNotify('Unable to complete live scoring request.', 'orange');
    } finally {
      setScoring(false);
    }
  }

  if (!customer) {
    return <div className="py-12 text-center text-sm text-[#9B9D95]">No customer profiles available.</div>;
  }

  const predRev = liveResult ? liveResult.predictions.next_month_revenue_rf : customer.predicted_revenue_rf;
  const predRevLr = liveResult ? liveResult.predictions.next_month_revenue_lr : customer.predicted_revenue_lr;
  const predMau = liveResult ? liveResult.predictions.next_month_active_users_rf : customer.predicted_mau_rf;
  const churnProb = liveResult ? liveResult.predictions.churn_probability_pct : customer.churn_probability;
  const riskTier = liveResult ? liveResult.predictions.churn_risk_tier : customer.risk_tier;
  const revDeltaPct = customer.mrr > 0 ? ((predRev - customer.mrr) / customer.mrr) * 100 : 0;

  return (
    <div className="space-y-8">
      <header className="border-b border-[#30332E] pb-6">
        <p className="text-xs text-[#9B9D95]">
          Individual account inspector · Snapshot {formatMonthShort(data.meta.end_month)}
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#F2F0E8] sm:text-4xl">
          Customer Profile Explorer
        </h1>
      </header>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Account Selector Sidebar */}
        <div className="editorial-panel flex flex-col p-4 xl:col-span-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#9B9D95]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find ID or plan..."
              className="w-full rounded-lg border border-[#30332E] bg-[#111210] py-2 pr-3 pl-8 text-xs text-[#F2F0E8] placeholder-[#6F726B] outline-none focus:border-[#B5E48C]"
            />
          </div>

          <div className="mt-3 max-h-[540px] space-y-1 overflow-y-auto pr-1">
            {matchingList.map((row) => {
              const active = row.customer_id === customer.customer_id;
              return (
                <button
                  key={row.customer_id}
                  type="button"
                  onClick={() => {
                    onSelectCustomer(row.customer_id);
                    setLiveResult(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                    active ? 'bg-[#B5E48C]/14 text-[#F2F0E8]' : 'text-[#9B9D95] hover:bg-[#212420] hover:text-[#F2F0E8]'
                  }`}
                >
                  <div>
                    <p className="font-mono font-medium text-[#F2F0E8]">{row.customer_id}</p>
                    <p className="text-[11px] text-[#9B9D95]">{row.plan}</p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className="text-[#F2F0E8]">{formatCurrency(row.mrr, 0)}</p>
                    <p className="text-[10px]" style={{ color: RISK_COLOR_MAP[row.risk_tier] }}>
                      {row.risk_tier}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Profile Detail */}
        <div className="space-y-6 xl:col-span-9">
          <div className="editorial-panel p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#30332E] pb-5">
              <div>
                <p className="text-xs text-[#9B9D95]">
                  {customer.plan} · {customer.channel} · Status:{' '}
                  <span className={customer.churn_status === 'Active' ? 'text-[#B5E48C]' : 'text-[#E07A5F]'}>
                    {customer.churn_status}
                  </span>
                </p>
                <h2 className="mt-1 font-mono text-2xl font-semibold text-[#F2F0E8]">
                  {customer.customer_id}
                </h2>
                <p className="mt-1 text-xs" style={{ color: SEGMENT_COLOR_MAP[customer.segment] }}>
                  {customer.segment}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void rescoreLive()}
                disabled={scoring}
                className="inline-flex items-center gap-2 rounded-lg border border-[#30332E] bg-[#111210] px-3.5 py-2 text-xs font-medium text-[#F2F0E8] transition-colors hover:border-[#B5E48C]/60 hover:text-[#B5E48C] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${scoring ? 'animate-spin' : ''}`} />
                {scoring ? 'Scoring...' : 'Re-score Live (.joblib)'}
              </button>
            </div>

            {/* Key Account Metrics */}
            <div className="mt-5 grid grid-cols-2 gap-6 sm:grid-cols-4">
              <div>
                <p className="text-xs text-[#9B9D95]">Current MRR</p>
                <p className="mt-1.5 font-mono text-xl font-semibold text-[#F2F0E8] tabular-nums">
                  {formatCurrency(customer.mrr, 2)}
                </p>
                <p className="text-[11px] text-[#9B9D95]">Base fee {formatCurrency(customer.fee, 2)}</p>
              </div>
              <div>
                <p className="text-xs text-[#9B9D95]">Predicted Next MRR (RF)</p>
                <p className="mt-1.5 font-mono text-xl font-semibold text-[#B5E48C] tabular-nums">
                  {formatCurrency(predRev, 2)}
                </p>
                <p className="font-mono text-[11px] text-[#9B9D95] tabular-nums">
                  {revDeltaPct >= 0 ? '+' : ''}
                  {revDeltaPct.toFixed(1)}% · LR {formatCurrency(predRevLr, 0)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#9B9D95]">Predicted Next MAU</p>
                <p className="mt-1.5 font-mono text-xl font-semibold text-[#B8A1E3] tabular-nums">
                  {Math.round(predMau)} MAU
                </p>
                <p className="font-mono text-[11px] text-[#9B9D95] tabular-nums">
                  Current: {customer.mau} MAU
                </p>
              </div>
              <div>
                <p className="text-xs text-[#9B9D95]">Supervised Churn Risk</p>
                <p
                  className="mt-1.5 font-mono text-xl font-semibold tabular-nums"
                  style={{ color: RISK_COLOR_MAP[riskTier] }}
                >
                  {churnProb.toFixed(1)}%
                </p>
                <p className="text-[11px] text-[#9B9D95]">{riskTier} risk tier</p>
              </div>
            </div>
          </div>

          {/* 6-Month Revenue History + Predicted Point */}
          <div className="editorial-panel p-6">
            <h3 className="text-base font-semibold text-[#F2F0E8]">6-Month Revenue History &amp; ML Projection</h3>
            <p className="mb-4 text-xs text-[#9B9D95]">
              Trailing monthly billing history (emerald) followed by trained Random Forest next-month projection (violet)
            </p>
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={historySeries} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="profileRevFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#B5E48C" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#B5E48C" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#30332E" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#9B9D95', fontSize: 11 }} axisLine={{ stroke: '#30332E' }} tickLine={false} />
                  <YAxis tickFormatter={(v) => `$${Math.round(Number(v))}`} tick={{ fill: '#9B9D95', fontSize: 11 }} axisLine={false} tickLine={false} width={56} />
                  <Tooltip contentStyle={TOOLTIP_CONTENT_STYLE} formatter={(v, n) => [formatCurrency(Number(v), 2), n === 'actual' ? 'Historical MRR' : 'ML Forecast']} />
                  <Area type="monotone" dataKey="actual" stroke="#B5E48C" strokeWidth={2} fill="url(#profileRevFill)" connectNulls={false} />
                  <Area type="monotone" dataKey="predicted" stroke="#B8A1E3" strokeWidth={2} strokeDasharray="5 4" fill="none" dot={{ r: 4, fill: '#B8A1E3' }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Behavioral Detail Grid */}
          <div className="editorial-panel p-6">
            <h3 className="mb-4 text-base font-semibold text-[#F2F0E8]">Behavioral &amp; Contract Attributes</h3>
            <div className="grid grid-cols-2 gap-y-4 gap-x-6 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-[#9B9D95]">Login Frequency</p>
                <p className="mt-1 font-mono text-[#F2F0E8] tabular-nums">{customer.login_frequency.toFixed(1)} / month</p>
              </div>
              <div>
                <p className="text-xs text-[#9B9D95]">Avg Session Duration</p>
                <p className="mt-1 font-mono text-[#F2F0E8] tabular-nums">{customer.session_duration.toFixed(1)} min</p>
              </div>
              <div>
                <p className="text-xs text-[#9B9D95]">Feature Adoption</p>
                <p className="mt-1 font-mono text-[#F2F0E8] tabular-nums">{customer.feature_usage.toFixed(1)}%</p>
              </div>
              <div>
                <p className="text-xs text-[#9B9D95]">Support Tickets</p>
                <p className="mt-1 font-mono text-[#F2F0E8] tabular-nums">{customer.support_tickets} / month</p>
              </div>
              <div>
                <p className="text-xs text-[#9B9D95]">Subscription Tenure</p>
                <p className="mt-1 font-mono text-[#F2F0E8] tabular-nums">{customer.tenure} months</p>
              </div>
              <div>
                <p className="text-xs text-[#9B9D95]">Customer Age</p>
                <p className="mt-1 font-mono text-[#F2F0E8] tabular-nums">{customer.age} yrs</p>
              </div>
            </div>

            {liveResult && (
              <div className="mt-5 border-t border-[#30332E] pt-4 text-xs text-[#9B9D95]">
                <p className="font-medium text-[#B5E48C]">Live Interpretation ({liveResult.engine.replace(/_/g, ' ')})</p>
                <p className="mt-1 leading-relaxed text-[#F2F0E8]">{liveResult.interpretation.summary}</p>
                <p className="mt-1 text-[#B8A1E3]">{liveResult.interpretation.recommendation}</p>
              </div>
            )}
          </div>

          {/* Longitudinal Customer Activity Timeline */}
          {customer.timeline && customer.timeline.length > 0 && (
            <div className="editorial-panel p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-[#F2F0E8]">Customer Activity Timeline</h3>
                  <p className="text-xs text-[#9B9D95]">
                    Persistent longitudinal history for {customer.customer_id}
                    {customer.signup_month ? ` · Cohort ${customer.signup_month}` : ''}
                  </p>
                </div>
                <span className="font-mono text-xs text-[#9B9D95] tabular-nums">
                  {customer.timeline.length} recent months
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#30332E] text-[#9B9D95]">
                      <th className="py-2 pr-3 font-medium">Month</th>
                      <th className="py-2 px-3 font-medium">Lifecycle Event</th>
                      <th className="py-2 px-3 font-medium">Plan</th>
                      <th className="py-2 px-3 text-right font-medium">MRR</th>
                      <th className="py-2 px-3 text-right font-medium">MAU</th>
                      <th className="py-2 px-3 text-right font-medium">Adoption</th>
                      <th className="py-2 pl-3 text-right font-medium">Tickets</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#252823] font-mono tabular-nums">
                    {[...customer.timeline].reverse().map((ev) => {
                      const evColor =
                        ev.event === 'Upgrade' || ev.event === 'Expansion' || ev.event === 'New'
                          ? 'text-[#B5E48C]'
                          : ev.event === 'Churned' || ev.event === 'Downgrade'
                            ? 'text-[#E07A5F]'
                            : ev.event === 'Contraction'
                              ? 'text-[#F2A65A]'
                              : 'text-[#9B9D95]';
                      return (
                        <tr key={ev.month} className="hover:bg-[#20231F]">
                          <td className="py-2.5 pr-3 text-[#F2F0E8]">{ev.month}</td>
                          <td className={`py-2.5 px-3 font-sans font-medium ${evColor}`}>{ev.event}</td>
                          <td className="py-2.5 px-3 font-sans text-[#F2F0E8]">{ev.plan}</td>
                          <td className="py-2.5 px-3 text-right text-[#F2F0E8]">{formatCurrency(ev.mrr, 0)}</td>
                          <td className="py-2.5 px-3 text-right text-[#F2F0E8]">{ev.mau}</td>
                          <td className="py-2.5 px-3 text-right text-[#9B9D95]">{ev.feature_usage.toFixed(1)}%</td>
                          <td className="py-2.5 pl-3 text-right text-[#9B9D95]">{ev.tickets}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
