import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';
import { getISTDateString } from '../lib/dateFormat';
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
  immediateOrders: 0, scheduledOrders: 0,
  monthlyOrders: [], categorySpend: [], topProducts: [], recentActivity: []
};

const BAR_H = 120;

function StatCard({ icon, labelEn, labelHi, value, sub, color, bg, onClick, lang, highlight }) {
  const Icon = icon;
  return (
    <div
      onClick={onClick}
      style={{
        backgroundColor: highlight ? color : (bg || 'white'),
        border: `1.5px solid ${highlight ? color : 'var(--border-color)'}`,
        borderRadius: 'var(--radius-md)',
        padding: '18px 16px',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'transform 0.15s, box-shadow 0.15s',
        position: 'relative', overflow: 'hidden',
      }}
      onMouseOver={e => { if (onClick) { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = 'var(--shadow-md)'; } }}
      onMouseOut={e => { if (onClick) { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = 'none'; } }}
    >
      {highlight && <div style={{ position: 'absolute', top: '-20px', right: '-20px', width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(255,255,255,0.12)', pointerEvents: 'none' }} />}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
        <div style={{ padding: '7px', backgroundColor: highlight ? 'rgba(255,255,255,0.2)' : (bg || '#f3f4f6'), borderRadius: '8px' }}>
          <Icon size={18} color={highlight ? 'white' : color} />
        </div>
        {onClick && <ArrowRight size={14} color={highlight ? 'rgba(255,255,255,0.6)' : 'var(--text-muted)'} />}
      </div>
      <div style={{ fontSize: '1.6rem', fontWeight: '800', color: highlight ? 'white' : color, lineHeight: 1, marginBottom: '4px' }}>
        {value}
      </div>
      <div style={{ fontSize: '0.78rem', fontWeight: '600', color: highlight ? 'rgba(255,255,255,0.85)' : 'var(--text-muted)', marginBottom: sub ? '4px' : '0' }}>
        {lang === 'en' ? labelEn : labelHi}
      </div>
      {sub && <div style={{ fontSize: '0.72rem', color: highlight ? 'rgba(255,255,255,0.6)' : 'var(--text-light)' }}>{sub}</div>}
    </div>
  );
}

function SectionHeader({ titleEn, titleHi, lang, action, onAction }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
      <h2 style={{ fontSize: '1.05rem', margin: 0 }}>{lang === 'en' ? titleEn : titleHi}</h2>
      {action && <button onClick={onAction} style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--accent-color)', display: 'flex', alignItems: 'center', gap: '4px' }}>{action} <ArrowRight size={13} /></button>}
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
      <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
        {lang === 'en' ? 'Loading your dashboard...' : 'डैशबोर्ड लोड हो रहा है...'}
      </div>
    );
  }

  return (
    <div className="animate-fade-in" style={{ paddingBottom: '64px', maxWidth: '1100px', margin: '0 auto' }}>

      {/* ── Header ─────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '28px' }}>
        <div>
          <h1 style={{ marginBottom: '4px' }}>{lang === 'en' ? 'My Business Dashboard' : 'मेरा बिज़नेस डैशबोर्ड'}</h1>
          <p style={{ margin: 0, fontSize: '0.875rem' }}>
            {[user?.name, user?.companyName].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px', minWidth: 0, maxWidth: '100%' }}>
          <div style={{ display: 'flex', gap: '6px', backgroundColor: '#f3f4f6', padding: '4px', borderRadius: 'var(--radius-full)', overflowX: 'auto', maxWidth: '100%' }}>
            {['all', '3m', '1m', 'custom'].map(p => (
              <button key={p} onClick={() => setPeriod(p)}
                style={{ padding: '5px 14px', borderRadius: 'var(--radius-full)', fontWeight: '600', fontSize: '0.8rem', backgroundColor: period === p ? 'white' : 'transparent', color: period === p ? 'var(--text-main)' : 'var(--text-muted)', boxShadow: period === p ? 'var(--shadow-sm)' : 'none', transition: 'all 0.15s', whiteSpace: 'nowrap', flexShrink: 0 }}>
                {p === 'all' ? (lang === 'en' ? 'All Time' : 'सभी')
                  : p === '3m' ? (lang === 'en' ? '3 Months' : '3 माह')
                  : p === '1m' ? (lang === 'en' ? 'This Month' : 'इस माह')
                  : (lang === 'en' ? 'Custom' : 'कस्टम')}
              </button>
            ))}
          </div>
          {period === 'custom' && (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '600' }}>
                {lang === 'en' ? 'From' : 'से'}
                <input
                  type="date" value={customFrom} max={customTo || todayIST}
                  onChange={e => setCustomFrom(e.target.value)}
                  style={{ padding: '5px 8px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', fontSize: '0.8rem' }}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '600' }}>
                {lang === 'en' ? 'To' : 'तक'}
                <input
                  type="date" value={customTo} min={customFrom || undefined} max={todayIST}
                  onChange={e => setCustomTo(e.target.value)}
                  style={{ padding: '5px 8px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', fontSize: '0.8rem' }}
                />
              </label>
            </div>
          )}
        </div>
      </div>

      {/* ── 1. Money Cards (most important for a retailer) ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '12px', marginBottom: '28px' }}>
        <StatCard lang={lang} icon={IndianRupee} labelEn="Total Spent" labelHi="कुल खर्च" value={`₹${(d.totalSpent / 1000).toFixed(1)}k`} sub={lang === 'en' ? 'All orders combined' : 'सभी ऑर्डर मिलाकर'} color="#1a1a2e" bg="#f8fafc" onClick={() => navigate('/orders')} highlight />
        <StatCard lang={lang} icon={AlertCircle} labelEn="Dues Pending" labelHi="बकाया राशि" value={`₹${(d.pendingDues / 1000).toFixed(1)}k`} sub={lang === 'en' ? 'Pay before delivery' : 'डिलीवरी से पहले चुकाएं'} color="#dc2626" bg="#fef2f2" onClick={() => navigate('/orders')} />
        <StatCard lang={lang} icon={CheckCircle2} labelEn="Amount Paid" labelHi="भुगतान हुआ" value={`₹${(d.paidAmount / 1000).toFixed(1)}k`} sub={lang === 'en' ? 'Fully cleared' : 'पूरी तरह चुका दिया'} color="#16a34a" bg="#f0fdf4" />
        <StatCard lang={lang} icon={TrendingUp} labelEn="Avg Order Value" labelHi="औसत ऑर्डर मूल्य" value={`₹${(d.avgOrderValue / 1000).toFixed(1)}k`} color="#7c3aed" bg="#f5f3ff" />
        <StatCard lang={lang} icon={IndianRupee} labelEn="Advance Paid" labelHi="अग्रिम भुगतान" value={`₹${d.advancePaid.toLocaleString('en-IN')}`} color="#0891b2" bg="#ecfeff" />
        <StatCard lang={lang} icon={IndianRupee} labelEn="GST Paid" labelHi="GST भुगतान" value={`₹${d.gstPaid.toLocaleString('en-IN')}`} sub="18% GST" color="#64748b" bg="#f8fafc" />
      </div>

      {/* ── 2. Order Status — Quick-Glance ──────────────── */}
      <div style={{ marginBottom: '28px' }}>
        <SectionHeader lang={lang} titleEn="Order Status" titleHi="ऑर्डर स्थिति" action={lang === 'en' ? 'View all' : 'सभी देखें'} onAction={() => navigate('/orders')} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
          {[
            { icon: Package, labelEn: 'Total Orders', labelHi: 'कुल ऑर्डर', value: d.totalOrders, color: '#1a1a2e', bg: '#f8fafc' },
            { icon: Clock, labelEn: 'Active Now', labelHi: 'अभी सक्रिय', value: d.activeOrders, color: '#f97316', bg: '#fff7ed' },
            { icon: CheckCircle2, labelEn: 'Delivered', labelHi: 'डिलीवर हुए', value: d.delivered, color: '#16a34a', bg: '#f0fdf4' },
            { icon: XCircle, labelEn: 'Cancelled', labelHi: 'रद्द हुए', value: d.cancelled, color: '#6b7280', bg: '#f9fafb' },
          ].map((c, i) => (
            <StatCard key={i} lang={lang} {...c} onClick={() => navigate('/orders')} />
          ))}
        </div>
      </div>

      {/* ── 3. Charts Row ────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px', marginBottom: '28px' }}>

        {/* Monthly Spending Trend */}
        <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '22px' }}>
          <SectionHeader lang={lang} titleEn="Monthly Spending (₹)" titleHi="मासिक खर्च (₹)" />
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px', height: `${BAR_H}px` }}>
            {d.monthlyOrders.map((m, i) => {
              const barH = m.spent > 0 ? Math.max((m.spent / maxSpent) * BAR_H, 10) : 0;
              const isLatest = i === d.monthlyOrders.length - 1;
              return (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', height: '100%', justifyContent: 'flex-end' }}>
                  {m.spent > 0 && <span style={{ fontSize: '0.6rem', fontWeight: '700', color: isLatest ? 'var(--accent-color)' : 'var(--text-muted)' }}>₹{(m.spent/1000).toFixed(0)}k</span>}
                  <div style={{
                    width: '100%',
                    height: `${barH}px`,
                    background: m.spent > 0
                      ? (isLatest ? 'linear-gradient(to top, var(--accent-color), #fb923c)' : 'linear-gradient(to top, #1a1a2e, #334155)')
                      : '#f3f4f6',
                    borderRadius: '5px 5px 0 0',
                    transition: 'height 0.5s ease',
                  }} />
                  <span style={{ fontSize: '0.68rem', color: isLatest ? 'var(--accent-color)' : 'var(--text-muted)', fontWeight: isLatest ? '700' : '500' }}>{m.month}</span>
                </div>
              );
            })}
          </div>
          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '12px', marginTop: '12px', display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
            <span style={{ color: 'var(--text-muted)' }}>{lang === 'en' ? 'Total this year' : 'इस साल कुल'}</span>
            <span style={{ fontWeight: '700', color: 'var(--text-main)' }}>₹{d.totalSpent.toLocaleString('en-IN')}</span>
          </div>
        </div>

        {/* Category Spend Breakdown */}
        <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '22px' }}>
          <SectionHeader lang={lang} titleEn="Spending by Category" titleHi="श्रेणी अनुसार खर्च" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {d.categorySpend.map((c, i) => {
              const pct = totalCatSpend > 0 ? (c.spent / totalCatSpend) * 100 : 0;
              return (
                <div key={i}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '1.1rem' }}>{c.icon}</span>
                      <div>
                        <div style={{ fontWeight: '600', fontSize: '0.875rem' }}>{lang === 'en' ? c.nameEn : c.nameHi}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{c.orders} {lang === 'en' ? 'orders' : 'ऑर्डर'}</div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: '700', fontSize: '0.9rem' }}>₹{c.spent.toLocaleString('en-IN')}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{pct.toFixed(0)}%</div>
                    </div>
                  </div>
                  <div style={{ height: '7px', backgroundColor: '#f3f4f6', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${pct}%`, backgroundColor: c.color, borderRadius: '999px', transition: 'width 0.7s ease' }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '12px', marginTop: '12px', display: 'flex', gap: '12px', fontSize: '0.8rem' }}>
            <div style={{ flex: 1, textAlign: 'center' }}>
              <div style={{ fontWeight: '700', color: 'var(--text-main)' }}>{d.immediateOrders}</div>
              <div style={{ color: 'var(--text-muted)' }}>{lang === 'en' ? '⚡ Immediate' : '⚡ तत्काल'}</div>
            </div>
            <div style={{ width: '1px', background: 'var(--border-color)' }} />
            <div style={{ flex: 1, textAlign: 'center' }}>
              <div style={{ fontWeight: '700', color: 'var(--text-main)' }}>{d.scheduledOrders}</div>
              <div style={{ color: 'var(--text-muted)' }}>{lang === 'en' ? '🕐 Scheduled' : '🕐 शेड्यूल'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* ── 4. Bottom Row: Top Products + Delivery + Activity ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>

        {/* Top Products */}
        <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '22px' }}>
          <SectionHeader lang={lang} titleEn="Most Ordered Products" titleHi="सबसे ज़्यादा ऑर्डर" action={lang === 'en' ? 'Reorder' : 'फिर ऑर्डर करें'} onAction={() => navigate('/catalogue')} />
          {d.topProducts.map((p, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '12px', paddingBottom: '12px', marginBottom: '12px', borderBottom: i < d.topProducts.length - 1 ? '1px solid var(--border-subtle)' : 'none' }}>
              <div style={{ width: '36px', height: '36px', borderRadius: 'var(--radius-sm)', backgroundColor: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem', flexShrink: 0 }}>
                {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: '600', fontSize: '0.85rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {lang === 'en' ? p.nameEn : p.nameHi}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {lang === 'en' ? `Last: ${p.lastOrdered}` : `आखिरी: ${p.lastOrdered}`}
                </div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{ fontWeight: '700', fontSize: '0.9rem' }}>{p.timesOrdered}×</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Qty {p.totalQty}</div>
              </div>
            </div>
          ))}
          <button onClick={() => navigate('/catalogue')} style={{ width: '100%', padding: '9px', border: '1.5px dashed var(--border-color)', borderRadius: 'var(--radius-sm)', fontSize: '0.82rem', fontWeight: '600', color: 'var(--accent-color)', backgroundColor: 'transparent', marginTop: '4px', cursor: 'pointer' }}>
            + {lang === 'en' ? 'Place Reorder' : 'फिर से ऑर्डर करें'}
          </button>
        </div>

        {/* Delivery Performance */}
        <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '22px' }}>
          <SectionHeader lang={lang} titleEn="Delivery Performance" titleHi="डिलीवरी प्रदर्शन" />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px' }}>
            {[
              { icon: '✅', labelEn: 'On-Time Deliveries', labelHi: 'समय पर डिलीवरी', value: d.onTimeDeliveries, color: '#16a34a', bg: '#f0fdf4' },
              { icon: '⏰', labelEn: 'Late Deliveries', labelHi: 'देर से डिलीवरी', value: d.lateDeliveries, color: '#f97316', bg: '#fff7ed' },
              { icon: '📅', labelEn: 'Avg. Delivery Days', labelHi: 'औसत डिलीवरी दिन', value: `${d.avgDeliveryDays}d`, color: '#2563eb', bg: '#eff6ff' },
              { icon: '🚚', labelEn: 'Completed Orders', labelHi: 'पूर्ण ऑर्डर', value: d.delivered, color: '#7c3aed', bg: '#f5f3ff' },
            ].map((item, i) => (
              <div key={i} style={{ backgroundColor: item.bg, borderRadius: 'var(--radius-sm)', padding: '12px', textAlign: 'center' }}>
                <div style={{ fontSize: '1.3rem', marginBottom: '4px' }}>{item.icon}</div>
                <div style={{ fontWeight: '800', fontSize: '1.2rem', color: item.color }}>{item.value}</div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '600', lineHeight: 1.3, marginTop: '2px' }}>
                  {lang === 'en' ? item.labelEn : item.labelHi}
                </div>
              </div>
            ))}
          </div>

          {/* Savings highlight */}
          <div style={{ background: 'linear-gradient(135deg, #f0fdf4, #dcfce7)', border: '1.5px solid #bbf7d0', borderRadius: 'var(--radius-sm)', padding: '14px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '1.5rem' }}>💰</span>
            <div>
              <div style={{ fontWeight: '700', color: '#15803d', fontSize: '1rem' }}>₹{d.savedAmount.toLocaleString('en-IN')} {lang === 'en' ? 'Saved' : 'बचाए'}</div>
              <div style={{ fontSize: '0.75rem', color: '#16a34a' }}>{lang === 'en' ? 'vs. local market rates' : 'स्थानीय बाज़ार दरों की तुलना में'}</div>
            </div>
          </div>
        </div>

        {/* Recent Activity Feed */}
        <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '22px' }}>
          <SectionHeader lang={lang} titleEn="Recent Activity" titleHi="हाल की गतिविधि" action={lang === 'en' ? 'My Orders' : 'मेरे ऑर्डर'} onAction={() => navigate('/orders')} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
            {d.recentActivity.map((a, i) => (
              <div key={i} style={{ display: 'flex', gap: '12px', paddingBottom: '14px', marginBottom: '14px', borderBottom: i < d.recentActivity.length - 1 ? '1px solid var(--border-subtle)' : 'none', position: 'relative' }}>
                {i < d.recentActivity.length - 1 && <div style={{ position: 'absolute', left: '17px', top: '32px', bottom: '-14px', width: '2px', backgroundColor: 'var(--border-subtle)' }} />}
                <div style={{ width: '34px', height: '34px', borderRadius: '50%', backgroundColor: `${a.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: '0.9rem', zIndex: 1 }}>
                  {a.icon}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: '600', fontSize: '0.85rem', color: 'var(--text-main)', marginBottom: '2px' }}>
                    {lang === 'en' ? a.messageEn : a.messageHi}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{a.date}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Quick action buttons */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
            <button onClick={() => navigate('/cart')} style={{ width: '100%', padding: '10px', backgroundColor: 'var(--primary-color)', color: 'white', borderRadius: 'var(--radius-sm)', fontWeight: '700', fontSize: '0.875rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', cursor: 'pointer' }}>
              <Package size={15} /> {lang === 'en' ? 'Start New Order' : 'नया ऑर्डर दें'}
            </button>
            <button onClick={() => navigate('/add-requirement')} style={{ width: '100%', padding: '10px', backgroundColor: 'var(--accent-light)', color: 'var(--accent-color)', border: '1.5px solid var(--accent-color)', borderRadius: 'var(--radius-sm)', fontWeight: '700', fontSize: '0.875rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', cursor: 'pointer' }}>
              <RefreshCw size={15} /> {lang === 'en' ? 'Submit Your Suggestion' : 'अपना सुझाव भेजें'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
