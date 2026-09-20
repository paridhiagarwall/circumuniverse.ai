import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';
import { getISTDateString } from '../lib/dateFormat';
import SectionHeader from '../components/ui/SectionHeader';
import {
  TrendingUp, Package, CheckCircle2, XCircle, Clock,
  AlertCircle, RefreshCw, ArrowRight, IndianRupee
} from 'lucide-react';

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

function StatCard({ icon, labelEn, labelHi, value, sub, color, bg, onClick, lang, highlight }) {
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
      className={`relative overflow-hidden rounded-[var(--radius-md)] py-[18px] px-4 border-[1.5px] transition-all duration-150 ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md' : 'cursor-default'
      }`}
    >
      {highlight && <div className="absolute -top-5 -right-5 w-20 h-20 rounded-full bg-white/[0.12] pointer-events-none" />}
      <div className="flex justify-between items-start mb-2.5">
        <div style={{ backgroundColor: highlight ? 'rgba(255,255,255,0.2)' : (bg || '#f3f4f6') }} className="p-[7px] rounded-lg">
          <Icon size={18} color={highlight ? 'white' : color} />
        </div>
        {onClick && <ArrowRight size={14} color={highlight ? 'rgba(255,255,255,0.6)' : 'var(--text-muted)'} />}
      </div>
      <div style={{ color: highlight ? 'white' : color }} className="text-[1.6rem] font-extrabold leading-none mb-1">
        {value}
      </div>
      <div className={`text-[0.78rem] font-semibold ${sub ? 'mb-1' : 'mb-0'} ${highlight ? 'text-white/85' : 'text-[color:var(--text-muted)]'}`}>
        {lang === 'en' ? labelEn : labelHi}
      </div>
      {sub && <div className={`text-[0.72rem] ${highlight ? 'text-white/60' : 'text-[color:var(--text-light)]'}`}>{sub}</div>}
    </div>
  );
}

export default function Analytics() {
  const { lang } = useLang();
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
      <div className="p-12 text-center text-[color:var(--text-muted)]">
        {lang === 'en' ? 'Loading your dashboard...' : 'डैशबोर्ड लोड हो रहा है...'}
      </div>
    );
  }

  return (
    <div className="animate-fade-in pb-16 max-w-[1100px] mx-auto">

      {/* ── Header ─────────────────────────────────────── */}
      <div className="flex justify-between items-start flex-wrap gap-3 mb-7">
        <div>
          <h1 className="mb-1">{lang === 'en' ? 'My Business Dashboard' : 'मेरा बिज़नेस डैशबोर्ड'}</h1>
          <p className="m-0 text-sm">
            {[user?.name, user?.companyName].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2 min-w-0 max-w-full">
          <div className="flex gap-1.5 bg-gray-100 p-1 rounded-[var(--radius-full)] overflow-x-auto max-w-full">
            {['all', '3m', '1m', 'custom'].map(p => (
              <button key={p} onClick={() => setPeriod(p)}
                className={`py-[5px] px-3.5 rounded-[var(--radius-full)] font-semibold text-[0.8rem] transition-all duration-150 whitespace-nowrap shrink-0 ${
                  period === p ? 'bg-white text-[color:var(--text-main)] shadow-[var(--shadow-sm)]' : 'bg-transparent text-[color:var(--text-muted)] shadow-none'
                }`}>
                {p === 'all' ? (lang === 'en' ? 'All Time' : 'सभी')
                  : p === '3m' ? (lang === 'en' ? '3 Months' : '3 माह')
                  : p === '1m' ? (lang === 'en' ? 'This Month' : 'इस माह')
                  : (lang === 'en' ? 'Custom' : 'कस्टम')}
              </button>
            ))}
          </div>
          {period === 'custom' && (
            <div className="flex gap-2 items-center flex-wrap">
              <label className="flex flex-col text-[0.7rem] text-[color:var(--text-muted)] font-semibold">
                {lang === 'en' ? 'From' : 'से'}
                <input
                  type="date" value={customFrom} max={customTo || todayIST}
                  onChange={e => setCustomFrom(e.target.value)}
                  className="py-[5px] px-2 rounded-[var(--radius-sm)] border border-[color:var(--border-color)] text-[0.8rem]"
                />
              </label>
              <label className="flex flex-col text-[0.7rem] text-[color:var(--text-muted)] font-semibold">
                {lang === 'en' ? 'To' : 'तक'}
                <input
                  type="date" value={customTo} min={customFrom || undefined} max={todayIST}
                  onChange={e => setCustomTo(e.target.value)}
                  className="py-[5px] px-2 rounded-[var(--radius-sm)] border border-[color:var(--border-color)] text-[0.8rem]"
                />
              </label>
            </div>
          )}
        </div>
      </div>

      {/* ── 1. Money Cards (most important for a retailer) ── */}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3 mb-7">
        <StatCard lang={lang} icon={IndianRupee} labelEn="Total Spent" labelHi="टोटल खर्च" value={`₹${(d.totalSpent / 1000).toFixed(1)}k`} sub={lang === 'en' ? 'All orders combined' : 'सभी ऑर्डर मिलाकर'} color="#1a1a2e" bg="#f8fafc" onClick={() => navigate('/orders')} highlight />
        <StatCard lang={lang} icon={AlertCircle} labelEn="Dues Pending" labelHi="बकाया अमाउंट" value={`₹${(d.pendingDues / 1000).toFixed(1)}k`} sub={lang === 'en' ? 'Pay before delivery' : 'डिलीवरी से पहले चुकाएं'} color="#dc2626" bg="#fef2f2" onClick={() => navigate('/orders')} />
        <StatCard lang={lang} icon={CheckCircle2} labelEn="Amount Paid" labelHi="पेमेंट हुआ" value={`₹${(d.paidAmount / 1000).toFixed(1)}k`} sub={lang === 'en' ? 'Fully cleared' : 'पूरी तरह चुका दिया'} color="#16a34a" bg="#f0fdf4" />
        <StatCard lang={lang} icon={TrendingUp} labelEn="Avg Order Value" labelHi="औसत ऑर्डर वैल्यू" value={`₹${(d.avgOrderValue / 1000).toFixed(1)}k`} color="#7c3aed" bg="#f5f3ff" />
        <StatCard lang={lang} icon={IndianRupee} labelEn="Advance Paid" labelHi="एडवांस पेमेंट" value={`₹${d.advancePaid.toLocaleString('en-IN')}`} color="#0891b2" bg="#ecfeff" />
        <StatCard lang={lang} icon={IndianRupee} labelEn="GST Paid" labelHi="GST पेमेंट" value={`₹${d.gstPaid.toLocaleString('en-IN')}`} sub="18% GST" color="#64748b" bg="#f8fafc" />
      </div>

      {/* ── 2. Order Status — Quick-Glance ──────────────── */}
      <div className="mb-7">
        <SectionHeader lang={lang} titleEn="Order Status" titleHi="ऑर्डर स्टेटस" action={lang === 'en' ? 'View all' : 'सभी देखें'} onAction={() => navigate('/orders')} />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2.5">
          {[
            { icon: Package, labelEn: 'Total Orders', labelHi: 'टोटल ऑर्डर', value: d.totalOrders, color: '#1a1a2e', bg: '#f8fafc' },
            { icon: Clock, labelEn: 'Active Now', labelHi: 'अभी एक्टिव', value: d.activeOrders, color: '#f97316', bg: '#fff7ed' },
            { icon: CheckCircle2, labelEn: 'Delivered', labelHi: 'डिलीवर हुए', value: d.delivered, color: '#16a34a', bg: '#f0fdf4' },
            { icon: XCircle, labelEn: 'Cancelled', labelHi: 'कैंसल हुए', value: d.cancelled, color: '#6b7280', bg: '#f9fafb' },
          ].map((c, i) => (
            <StatCard key={i} lang={lang} {...c} onClick={() => navigate('/orders')} />
          ))}
        </div>
      </div>

      {/* ── 3. Charts Row ────────────────────────────────── */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-4 mb-7">

        {/* Monthly Spending Trend */}
        <div className="bg-white border border-[color:var(--border-color)] rounded-[var(--radius-md)] p-[22px]">
          <SectionHeader lang={lang} titleEn="Monthly Spending (₹)" titleHi="मासिक खर्च (₹)" />
          {/* Bar heights are computed per-datapoint from live spend data —
              genuinely dynamic, kept as inline style; everything else in
              this chart (layout/spacing/type) converted. */}
          <div style={{ height: `${BAR_H}px` }} className="flex items-end gap-2">
            {d.monthlyOrders.map((m, i) => {
              const barH = m.spent > 0 ? Math.max((m.spent / maxSpent) * BAR_H, 10) : 0;
              const isLatest = i === d.monthlyOrders.length - 1;
              return (
                <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  {m.spent > 0 && <span className={`text-[0.6rem] font-bold ${isLatest ? 'text-[color:var(--accent-color)]' : 'text-[color:var(--text-muted)]'}`}>₹{(m.spent/1000).toFixed(0)}k</span>}
                  <div style={{
                    height: `${barH}px`,
                    background: m.spent > 0
                      ? (isLatest ? 'linear-gradient(to top, var(--accent-color), #fb923c)' : 'linear-gradient(to top, #1a1a2e, #334155)')
                      : '#f3f4f6',
                  }} className="w-full rounded-t-[5px] transition-[height] duration-500 ease-out" />
                  <span className={`text-[0.68rem] ${isLatest ? 'text-[color:var(--accent-color)] font-bold' : 'text-[color:var(--text-muted)] font-medium'}`}>{m.month}</span>
                </div>
              );
            })}
          </div>
          <div className="border-t border-[color:var(--border-color)] pt-3 mt-3 flex justify-between text-[0.8rem]">
            <span className="text-[color:var(--text-muted)]">{lang === 'en' ? 'Total this year' : 'इस साल टोटल'}</span>
            <span className="font-bold text-[color:var(--text-main)]">₹{d.totalSpent.toLocaleString('en-IN')}</span>
          </div>
        </div>

        {/* Category Spend Breakdown */}
        <div className="bg-white border border-[color:var(--border-color)] rounded-[var(--radius-md)] p-[22px]">
          <SectionHeader lang={lang} titleEn="Spending by Category" titleHi="कैटेगरी अनुसार खर्च" />
          <div className="flex flex-col gap-3.5">
            {d.categorySpend.map((c, i) => {
              const pct = totalCatSpend > 0 ? (c.spent / totalCatSpend) * 100 : 0;
              return (
                <div key={i}>
                  <div className="flex justify-between items-center mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[1.1rem]">{c.icon}</span>
                      <div>
                        <div className="font-semibold text-sm">{lang === 'en' ? c.nameEn : c.nameHi}</div>
                        <div className="text-[0.72rem] text-[color:var(--text-muted)]">{c.orders} {lang === 'en' ? 'orders' : 'ऑर्डर'}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-[0.9rem]">₹{c.spent.toLocaleString('en-IN')}</div>
                      <div className="text-[0.72rem] text-[color:var(--text-muted)]">{pct.toFixed(0)}%</div>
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
          <div className="border-t border-[color:var(--border-color)] pt-3 mt-3 flex gap-3 text-[0.8rem]">
            <div className="flex-1 text-center">
              <div className="font-bold text-[color:var(--text-main)]">{d.immediateOrders}</div>
              <div className="text-[color:var(--text-muted)]">{lang === 'en' ? '⚡ Immediate' : '⚡ तत्काल'}</div>
            </div>
            <div className="w-px bg-[color:var(--border-color)]" />
            <div className="flex-1 text-center">
              <div className="font-bold text-[color:var(--text-main)]">{d.scheduledOrders}</div>
              <div className="text-[color:var(--text-muted)]">{lang === 'en' ? '🕐 Scheduled' : '🕐 शेड्यूल'}</div>
            </div>
            <div className="w-px bg-[color:var(--border-color)]" />
            <div className="flex-1 text-center">
              <div className="font-bold text-[color:var(--text-main)]">{d.businessOrders}</div>
              <div className="text-[color:var(--text-muted)]">{lang === 'en' ? '🏢 Business' : '🏢 बिज़नेस'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* ── 4. Bottom Row: Top Products + Delivery + Activity ── */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">

        {/* Top Products */}
        <div className="bg-white border border-[color:var(--border-color)] rounded-[var(--radius-md)] p-[22px]">
          <SectionHeader lang={lang} titleEn="Most Ordered Products" titleHi="सबसे ज़्यादा ऑर्डर" action={lang === 'en' ? 'Reorder' : 'फिर ऑर्डर करें'} onAction={() => navigate('/catalogue')} />
          {d.topProducts.map((p, i) => (
            <div key={i} className={`flex items-center gap-3 pb-3 mb-3 ${i < d.topProducts.length - 1 ? 'border-b border-[color:var(--border-subtle)]' : ''}`}>
              <div className="w-9 h-9 rounded-[var(--radius-sm)] bg-gray-100 flex items-center justify-center text-[1.1rem] shrink-0">
                {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-[0.85rem] whitespace-nowrap overflow-hidden text-ellipsis">
                  {lang === 'en' ? p.nameEn : p.nameHi}
                </div>
                <div className="text-[0.72rem] text-[color:var(--text-muted)]">
                  {lang === 'en' ? `Last: ${p.lastOrdered}` : `आखिरी: ${p.lastOrdered}`}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-bold text-[0.9rem]">{p.timesOrdered}×</div>
                <div className="text-[0.72rem] text-[color:var(--text-muted)]">Qty {p.totalQty}</div>
              </div>
            </div>
          ))}
          <button onClick={() => navigate('/catalogue')} className="w-full py-[9px] border-[1.5px] border-dashed border-[color:var(--border-color)] rounded-[var(--radius-sm)] text-[0.82rem] font-semibold text-[color:var(--accent-color)] bg-transparent mt-1 cursor-pointer">
            + {lang === 'en' ? 'Place Reorder' : 'फिर से ऑर्डर करें'}
          </button>
        </div>

        {/* Delivery Performance */}
        <div className="bg-white border border-[color:var(--border-color)] rounded-[var(--radius-md)] p-[22px]">
          <SectionHeader lang={lang} titleEn="Delivery Performance" titleHi="डिलीवरी परफॉर्मेंस" />
          <div className="grid grid-cols-2 gap-3 mb-5">
            {[
              { icon: '✅', labelEn: 'On-Time Deliveries', labelHi: 'समय पर डिलीवरी', value: d.onTimeDeliveries, textClass: 'text-green-600', bgClass: 'bg-green-50' },
              { icon: '⏰', labelEn: 'Late Deliveries', labelHi: 'देर से डिलीवरी', value: d.lateDeliveries, textClass: 'text-orange-500', bgClass: 'bg-orange-50' },
              { icon: '📅', labelEn: 'Avg. Delivery Days', labelHi: 'औसत डिलीवरी दिन', value: `${d.avgDeliveryDays}d`, textClass: 'text-blue-600', bgClass: 'bg-blue-50' },
              { icon: '🚚', labelEn: 'Completed Orders', labelHi: 'कम्पलीट ऑर्डर', value: d.delivered, textClass: 'text-violet-600', bgClass: 'bg-violet-50' },
            ].map((item, i) => (
              <div key={i} className={`${item.bgClass} rounded-[var(--radius-sm)] p-3 text-center`}>
                <div className="text-[1.3rem] mb-1">{item.icon}</div>
                <div className={`font-extrabold text-[1.2rem] ${item.textClass}`}>{item.value}</div>
                <div className="text-[0.7rem] text-[color:var(--text-muted)] font-semibold leading-[1.3] mt-0.5">
                  {lang === 'en' ? item.labelEn : item.labelHi}
                </div>
              </div>
            ))}
          </div>

          {/* Savings highlight — every color here (#f0fdf4/#dcfce7/#bbf7d0/
              #15803d/#16a34a) is an exact Tailwind green-50/100/200/700/600
              match, and 135deg is exactly bg-gradient-to-br. */}
          <div className="bg-gradient-to-br from-green-50 to-green-100 border-[1.5px] border-green-200 rounded-[var(--radius-sm)] p-3.5 flex items-center gap-3">
            <span className="text-2xl">💰</span>
            <div>
              <div className="font-bold text-green-700 text-base">₹{d.savedAmount.toLocaleString('en-IN')} {lang === 'en' ? 'Saved' : 'बचाए'}</div>
              <div className="text-[0.75rem] text-green-600">{lang === 'en' ? 'vs. local market rates' : 'स्थानीय बाज़ार दरों की तुलना में'}</div>
            </div>
          </div>
        </div>

        {/* Recent Activity Feed */}
        <div className="bg-white border border-[color:var(--border-color)] rounded-[var(--radius-md)] p-[22px]">
          <SectionHeader lang={lang} titleEn="Recent Activity" titleHi="हाल की एक्टिविटी" action={lang === 'en' ? 'My Orders' : 'मेरे ऑर्डर'} onAction={() => navigate('/orders')} />
          <div className="flex flex-col">
            {d.recentActivity.map((a, i) => (
              <div key={i} className={`relative flex gap-3 pb-3.5 mb-3.5 ${i < d.recentActivity.length - 1 ? 'border-b border-[color:var(--border-subtle)]' : ''}`}>
                {i < d.recentActivity.length - 1 && <div className="absolute left-[17px] top-8 -bottom-3.5 w-0.5 bg-[color:var(--border-subtle)]" />}
                {/* a.color is per-activity-type data (arbitrary hex) with an
                    alpha-hex suffix for a translucent icon background — no
                    static class can express that, kept dynamic. */}
                <div style={{ backgroundColor: `${a.color}18` }} className="w-[34px] h-[34px] rounded-full flex items-center justify-center shrink-0 text-[0.9rem] z-[1]">
                  {a.icon}
                </div>
                <div className="flex-1">
                  <div className="font-semibold text-[0.85rem] text-[color:var(--text-main)] mb-0.5">
                    {lang === 'en' ? a.messageEn : a.messageHi}
                  </div>
                  <div className="text-[0.72rem] text-[color:var(--text-muted)]">{a.date}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Quick action buttons */}
          <div className="flex flex-col gap-2 mt-2">
            <button onClick={() => navigate('/cart')} className="w-full py-2.5 bg-[color:var(--primary-color)] text-white rounded-[var(--radius-sm)] font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer">
              <Package size={15} /> {lang === 'en' ? 'Start New Order' : 'नया ऑर्डर दें'}
            </button>
            <button onClick={() => navigate('/add-requirement')} className="w-full py-2.5 bg-[color:var(--accent-light)] text-[color:var(--accent-color)] border-[1.5px] border-[color:var(--accent-color)] rounded-[var(--radius-sm)] font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer">
              <RefreshCw size={15} /> {lang === 'en' ? 'Submit Your Suggestion' : 'अपना सुझाव भेजें'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
