import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';
import { getISTDateString } from '../lib/dateFormat';
import SectionHeader from '../components/ui/SectionHeader';
import {
  TrendingUp, Package, CheckCircle2, XCircle, Clock,
  AlertCircle, RefreshCw, ArrowRight, IndianRupee
} from 'lucide-react';
import { useLang } from '../lib/i18n';

// IST calendar-date arithmetic, same UTC-based approach as
// getISTTomorrowDateString in lib/dateFormat.js — avoids local-timezone
// month/day rollover bugs near a boundary, computed off IST's own calendar
// date rather than the viewing device's zone.
function istDateNMonthsAgo(monthsBack) {
  const [y, m, d] = getISTDateString().split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 - monthsBack, d)).toISOString().slice(0, 10);
}
function istFirstOfThisMonth() {
  const [y, m] = getISTDateString().split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
}

// Maps a period key to a { from, to } IST date-string range for the
// analytics API — 'all' sends neither bound, 'custom' is resolved by the
// caller from the user's own From/To inputs.
function periodToRange(period) {
  const today = getISTDateString();
  if (period === '3m') return { from: istDateNMonthsAgo(3), to: today };
  if (period === '1m') return { from: istFirstOfThisMonth(), to: today };
  return { from: null, to: null };
}

const EMPTY_ANALYTICS = {
  totalOrders: 0, activeOrders: 0, delivered: 0, cancelled: 0, failed: 0,
  totalSpent: 0, paidAmount: 0, pendingDues: 0, advancePaid: 0, savedAmount: 0, gstPaid: 0, avgOrderValue: 0,
  onTimeDeliveries: 0, lateDeliveries: 0, avgDeliveryDays: 0,
  immediateOrders: 0, scheduledOrders: 0, businessOrders: 0,
  monthlyOrders: [], categorySpend: [], topProducts: [], recentActivity: []
};

const BAR_H = 120;

function StatCard({ icon, label, value, sub, color, bg, onClick, highlight }) {
  const Icon = icon;
  return (
    <div
      onClick={onClick}
      // backgroundColor/borderColor stay dynamic — `color`/`bg` are
      // per-stat data props (arbitrary hex), not a fixed design token, so
      // there's no static Tailwind class that could express them. Hover
      // (translateY + shadow) moved from onMouseOver/Out DOM mutation to
      // plain CSS hover: variants — same effect, no JS needed for it.
      style={{
        backgroundColor: highlight ? color : (bg || 'white'),
        borderColor: highlight ? color : 'var(--border-color)',
      }}
      className={`relative overflow-hidden rounded-md py-[18px] px-4 border-[1.5px] transition-all duration-150 ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md' : 'cursor-default'
      }`}
    >
      {highlight && <div className="absolute -top-5 -right-5 w-20 h-20 rounded-full bg-white/12 pointer-events-none" />}
      <div className="flex justify-between items-start mb-2.5">
        <div style={{ backgroundColor: highlight ? 'rgba(255,255,255,0.2)' : (bg || '#f3f4f6') }} className="p-[7px] rounded-lg">
          <Icon size={18} color={highlight ? 'white' : color} />
        </div>
        {onClick && <ArrowRight size={14} color={highlight ? 'rgba(255,255,255,0.6)' : 'var(--text-muted)'} />}
      </div>
      <div style={{ color: highlight ? 'white' : color }} className="text-[1.6rem] font-extrabold leading-none mb-1">
        {value}
      </div>
      <div className={`text-[0.78rem] font-semibold ${sub ? 'mb-1' : 'mb-0'} ${highlight ? 'text-white/85' : 'text-(--text-muted)'}`}>
        {label}
      </div>
      {sub && <div className={`text-[0.72rem] ${highlight ? 'text-white/60' : 'text-(--text-light)'}`}>{sub}</div>}
    </div>
  );
}

export default function Analytics() {
  const { t, tf } = useLang();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [period, setPeriod] = useState('all');
  // Only meaningful while period === 'custom' — the user's own From/To picks.
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [d, setD] = useState(EMPTY_ANALYTICS);
  const [loading, setLoading] = useState(true);
  // Distinct from `loading`: only the very first fetch should blank the
  // whole page (including the period picker itself) — a period switch
  // afterwards should refetch in place, not hide the picker the user just
  // clicked.
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const todayIST = getISTDateString();

  useEffect(() => {
    if (!user) return;
    // Custom range: wait for both ends before refetching, so a half-picked
    // range doesn't fire a request scoped to just one open-ended bound.
    if (period === 'custom' && (!customFrom || !customTo)) return;

    const { from, to } = period === 'custom' ? { from: customFrom, to: customTo } : periodToRange(period);
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const qs = params.toString();

    setLoading(true);
    apiFetch(`/orders/analytics/summary${qs ? `?${qs}` : ''}`)
      .then(setD)
      .catch(err => console.error('Failed to load analytics:', err))
      .finally(() => { setLoading(false); setHasLoadedOnce(true); });
  }, [user, period, customFrom, customTo]);

  const maxSpent = Math.max(...d.monthlyOrders.map(m => m.spent), 1);
  const totalCatSpend = d.categorySpend.reduce((s, c) => s + c.spent, 0);

  if (loading && !hasLoadedOnce) {
    return (
      <div className="p-12 text-center text-(--text-muted)">
        {t('Loading your dashboard...')}
      </div>
    );
  }

  return (
    <div className="animate-fade-in pb-16 max-w-[1100px] mx-auto">

      {/* ── Header ─────────────────────────────────────── */}
      <div className="flex justify-between items-start flex-wrap gap-3 mb-7">
        <div>
          <h1 className="mb-1">{t('My Business Dashboard')}</h1>
          <p className="m-0 text-sm">
            {[user?.name, user?.companyName].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2 min-w-0 max-w-full">
          <div className="flex gap-1.5 bg-gray-100 p-1 rounded-(--radius-full) overflow-x-auto max-w-full">
            {['all', '3m', '1m', 'custom'].map(p => (
              <button key={p} onClick={() => setPeriod(p)}
                className={`py-[5px] px-3.5 rounded-(--radius-full) font-semibold text-[0.8rem] transition-all duration-150 whitespace-nowrap shrink-0 ${
                  period === p ? 'bg-white text-(--text-main) shadow-(--elevation-sm)' : 'bg-transparent text-(--text-muted) shadow-none'
                }`}>
                {p === 'all' ? (t('All Time'))
                  : p === '3m' ? (t('3 Months'))
                  : p === '1m' ? (t('This Month'))
                  : (t('Custom'))}
              </button>
            ))}
          </div>
          {period === 'custom' && (
            <div className="flex gap-2 items-center flex-wrap">
              <label className="flex flex-col text-[0.7rem] text-(--text-muted) font-semibold">
                {t('From')}
                <input
                  type="date" value={customFrom} max={customTo || todayIST}
                  onChange={e => setCustomFrom(e.target.value)}
                  className="py-[5px] px-2 rounded-sm border border-(--border-color) text-[0.8rem]"
                />
              </label>
              <label className="flex flex-col text-[0.7rem] text-(--text-muted) font-semibold">
                {t('To')}
                <input
                  type="date" value={customTo} min={customFrom || undefined} max={todayIST}
                  onChange={e => setCustomTo(e.target.value)}
                  className="py-[5px] px-2 rounded-sm border border-(--border-color) text-[0.8rem]"
                />
              </label>
            </div>
          )}
        </div>
      </div>

      {/* ── 1. Money Cards (most important for a retailer) ── */}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3 mb-7">
        <StatCard icon={IndianRupee} label={t('Total Spent')} value={`₹${(d.totalSpent / 1000).toFixed(1)}k`} sub={'All orders combined'} color="#1a1a2e" bg="#f8fafc" onClick={() => navigate('/orders')} highlight />
        <StatCard icon={AlertCircle} label={t('Dues Pending')} value={`₹${(d.pendingDues / 1000).toFixed(1)}k`} sub={'Pay before delivery'} color="#dc2626" bg="#fef2f2" onClick={() => navigate('/orders')} />
        <StatCard icon={CheckCircle2} label={t('Amount Paid')} value={`₹${(d.paidAmount / 1000).toFixed(1)}k`} sub={'Fully cleared'} color="#16a34a" bg="#f0fdf4" />
        <StatCard icon={TrendingUp} label={t('Avg Order Value')} value={`₹${(d.avgOrderValue / 1000).toFixed(1)}k`} color="#7c3aed" bg="#f5f3ff" />
        <StatCard icon={IndianRupee} label={t('Advance Paid')} value={`₹${d.advancePaid.toLocaleString('en-IN')}`} color="#0891b2" bg="#ecfeff" />
        <StatCard icon={IndianRupee} label={t('GST Paid')} value={`₹${d.gstPaid.toLocaleString('en-IN')}`} sub="18% GST" color="#64748b" bg="#f8fafc" />
      </div>

      {/* ── 2. Order Status — Quick-Glance ──────────────── */}
      <div className="mb-7">
        <SectionHeader title={t('Order Status')} action={t('View all')} onAction={() => navigate('/orders')} />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2.5">
          {[
            { icon: Package, label: 'Total Orders', value: d.totalOrders, color: '#1a1a2e', bg: '#f8fafc' },
            { icon: Clock, label: 'Active Now', value: d.activeOrders, color: '#f97316', bg: '#fff7ed' },
            { icon: CheckCircle2, label: 'Delivered', value: d.delivered, color: '#16a34a', bg: '#f0fdf4' },
            { icon: XCircle, label: 'Cancelled', value: d.cancelled, color: '#6b7280', bg: '#f9fafb' },
          ].map((c, i) => (
            <StatCard key={i} {...c} onClick={() => navigate('/orders')} />
          ))}
        </div>
      </div>

      {/* ── 3. Charts Row ────────────────────────────────── */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-4 mb-7">

        {/* Monthly Spending Trend */}
        <div className="bg-white border border-(--border-color) rounded-md p-[22px]">
          <SectionHeader title={t('Monthly Spending (₹)')} />
          {/* Bar heights are computed per-datapoint from live spend data —
              genuinely dynamic, kept as inline style; everything else in
              this chart (layout/spacing/type) converted. */}
          <div style={{ height: `${BAR_H}px` }} className="flex items-end gap-2">
            {d.monthlyOrders.map((m, i) => {
              const barH = m.spent > 0 ? Math.max((m.spent / maxSpent) * BAR_H, 10) : 0;
              const isLatest = i === d.monthlyOrders.length - 1;
              return (
                <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  {m.spent > 0 && <span className={`text-[0.6rem] font-bold ${isLatest ? 'text-(--accent-color)' : 'text-(--text-muted)'}`}>₹{(m.spent/1000).toFixed(0)}k</span>}
                  <div style={{
                    height: `${barH}px`,
                    background: m.spent > 0
                      ? (isLatest ? 'linear-gradient(to top, var(--accent-color), #fb923c)' : 'linear-gradient(to top, #1a1a2e, #334155)')
                      : '#f3f4f6',
                  }} className="w-full rounded-t-[5px] transition-[height] duration-500 ease-out" />
                  <span className={`text-[0.68rem] ${isLatest ? 'text-(--accent-color) font-bold' : 'text-(--text-muted) font-medium'}`}>{m.month}</span>
                </div>
              );
            })}
          </div>
          <div className="border-t border-(--border-color) pt-3 mt-3 flex justify-between text-[0.8rem]">
            <span className="text-(--text-muted)">{t('Total this year')}</span>
            <span className="font-bold text-(--text-main)">₹{d.totalSpent.toLocaleString('en-IN')}</span>
          </div>
        </div>

        {/* Category Spend Breakdown */}
        <div className="bg-white border border-(--border-color) rounded-md p-[22px]">
          <SectionHeader title={t('Spending by Category')} />
          <div className="flex flex-col gap-3.5">
            {d.categorySpend.map((c, i) => {
              const pct = totalCatSpend > 0 ? (c.spent / totalCatSpend) * 100 : 0;
              return (
                <div key={i}>
                  <div className="flex justify-between items-center mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[1.1rem]">{c.icon}</span>
                      <div>
                        <div className="font-semibold text-sm">{tf(c, 'name')}</div>
                        <div className="text-[0.72rem] text-(--text-muted)">{c.orders} {t('orders')}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-[0.9rem]">₹{c.spent.toLocaleString('en-IN')}</div>
                      <div className="text-[0.72rem] text-(--text-muted)">{pct.toFixed(0)}%</div>
                    </div>
                  </div>
                  {/* Category color and computed percentage width are live
                      data — kept dynamic; track background/shape are static. */}
                  <div className="h-[7px] bg-gray-100 rounded-full overflow-hidden">
                    <div style={{ width: `${pct}%`, backgroundColor: c.color }} className="h-full rounded-full transition-[width] duration-700 ease-out" />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="border-t border-(--border-color) pt-3 mt-3 flex gap-3 text-[0.8rem]">
            <div className="flex-1 text-center">
              <div className="font-bold text-(--text-main)">{d.immediateOrders}</div>
              <div className="text-(--text-muted)">{t('⚡ Immediate')}</div>
            </div>
            <div className="w-px bg-(--border-color)" />
            <div className="flex-1 text-center">
              <div className="font-bold text-(--text-main)">{d.scheduledOrders}</div>
              <div className="text-(--text-muted)">{t('🕐 Scheduled')}</div>
            </div>
            <div className="w-px bg-(--border-color)" />
            <div className="flex-1 text-center">
              <div className="font-bold text-(--text-main)">{d.businessOrders}</div>
              <div className="text-(--text-muted)">{t('🏢 Business')}</div>
            </div>
          </div>
        </div>
      </div>

      {/* ── 4. Bottom Row: Top Products + Delivery + Activity ── */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">

        {/* Top Products */}
        <div className="bg-white border border-(--border-color) rounded-md p-[22px]">
          <SectionHeader title={t('Most Ordered Products')} action={t("Reorder")} onAction={() => navigate("/catalogue")} />
          {d.topProducts.map((p, i) => (
            <div key={i} className={`flex items-center gap-3 pb-3 mb-3 ${i < d.topProducts.length - 1 ? 'border-b border-(--border-subtle)' : ''}`}>
              <div className="w-9 h-9 rounded-sm bg-gray-100 flex items-center justify-center text-[1.1rem] shrink-0">
                {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-[0.85rem] whitespace-nowrap overflow-hidden text-ellipsis">
                  {tf(p, 'name')}
                </div>
                <div className="text-[0.72rem] text-(--text-muted)">
                  {`Last: ${p.lastOrdered}`}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-bold text-[0.9rem]">{p.timesOrdered}×</div>
                <div className="text-[0.72rem] text-(--text-muted)">{t('Qty')} {p.totalQty}</div>
              </div>
            </div>
          ))}
          <button onClick={() => navigate('/catalogue')} className="w-full py-[9px] border-[1.5px] border-dashed border-(--border-color) rounded-sm text-[0.82rem] font-semibold text-(--accent-color) bg-transparent mt-1 cursor-pointer">
            + {t('Place Reorder')}
          </button>
        </div>

        {/* Delivery Performance */}
        <div className="bg-white border border-(--border-color) rounded-md p-[22px]">
          <SectionHeader title={t('Delivery Performance')} />
          <div className="grid grid-cols-2 gap-3 mb-5">
            {[
              { icon: '✅', labelEn: 'On-Time Deliveries', value: d.onTimeDeliveries, textClass: 'text-green-600', bgClass: 'bg-green-50' },
              { icon: '⏰', labelEn: 'Late Deliveries', value: d.lateDeliveries, textClass: 'text-orange-500', bgClass: 'bg-orange-50' },
              { icon: '📅', labelEn: 'Avg. Delivery Days', value: `${d.avgDeliveryDays}d`, textClass: 'text-primary', bgClass: 'bg-primary-tint' },
              { icon: '🚚', labelEn: 'Completed Orders', value: d.delivered, textClass: 'text-violet-600', bgClass: 'bg-violet-50' },
            ].map((item, i) => (
              <div key={i} className={`${item.bgClass} rounded-sm p-3 text-center`}>
                <div className="text-[1.3rem] mb-1">{item.icon}</div>
                <div className={`font-extrabold text-[1.2rem] ${item.textClass}`}>{item.value}</div>
                <div className="text-[0.7rem] text-(--text-muted) font-semibold leading-[1.3] mt-0.5">
                  {t(item.labelEn)}
                </div>
              </div>
            ))}
          </div>

          {/* Savings highlight — every color here (#f0fdf4/#dcfce7/#bbf7d0/
              #15803d/#16a34a) is an exact Tailwind green-50/100/200/700/600
              match, and 135deg is exactly bg-gradient-to-br. */}
          <div className="bg-linear-to-br from-green-50 to-green-100 border-[1.5px] border-green-200 rounded-sm p-3.5 flex items-center gap-3">
            <span className="text-2xl">💰</span>
            <div>
              <div className="font-bold text-green-700 text-base">₹{d.savedAmount.toLocaleString('en-IN')} {t('Saved')}</div>
              <div className="text-[0.75rem] text-green-600">{t('vs. local market rates')}</div>
            </div>
          </div>
        </div>

        {/* Recent Activity Feed */}
        <div className="bg-white border border-(--border-color) rounded-md p-[22px]">
          <SectionHeader title={t('Recent Activity')} action={t("My Orders")} onAction={() => navigate("/orders")} />
          <div className="flex flex-col">
            {d.recentActivity.map((a, i) => (
              <div key={i} className={`relative flex gap-3 pb-3.5 mb-3.5 ${i < d.recentActivity.length - 1 ? 'border-b border-(--border-subtle)' : ''}`}>
                {i < d.recentActivity.length - 1 && <div className="absolute left-[17px] top-8 -bottom-3.5 w-0.5 bg-(--border-subtle)" />}
                {/* a.color is per-activity-type data (arbitrary hex) with an
                    alpha-hex suffix for a translucent icon background — no
                    static class can express that, kept dynamic. */}
                <div style={{ backgroundColor: `${a.color}18` }} className="w-[34px] h-[34px] rounded-full flex items-center justify-center shrink-0 text-[0.9rem] z-1">
                  {a.icon}
                </div>
                <div className="flex-1">
                  <div className="font-semibold text-[0.85rem] text-(--text-main) mb-0.5">
                    {a.messageEn}
                  </div>
                  <div className="text-[0.72rem] text-(--text-muted)">{a.date}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Quick action buttons */}
          <div className="flex flex-col gap-2 mt-2">
            <button onClick={() => navigate('/cart')} className="w-full py-2.5 bg-(--primary-color) text-white rounded-sm font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer">
              <Package size={15} /> {t('Start New Order')}
            </button>
            <button onClick={() => navigate('/add-requirement')} className="w-full py-2.5 bg-(--accent-light) text-(--accent-color) border-[1.5px] border-(--accent-color) rounded-sm font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer">
              <RefreshCw size={15} /> {t('Submit Your Suggestion')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
