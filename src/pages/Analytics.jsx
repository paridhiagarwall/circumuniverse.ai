import { useLang } from '../contexts/LangContext';
import { analyticsData } from '../data/demo';
import { Package, Clock, CheckCircle2, XCircle, TrendingUp, Truck, DollarSign, AlertCircle, BarChart2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const KPI_CARDS = [
  { key: 'totalOrders', labelEn: 'Total Orders', labelHi: 'कुल ऑर्डर', icon: Package, color: '#0f172a', bg: '#f8fafc' },
  { key: 'inProgress', labelEn: 'In Progress', labelHi: 'प्रक्रियाधीन', icon: Clock, color: '#2563eb', bg: '#eff6ff' },
  { key: 'successfullyOrdered', labelEn: 'Successfully Ordered', labelHi: 'सफल ऑर्डर', icon: CheckCircle2, color: '#16a34a', bg: '#f0fdf4' },
  { key: 'pending', labelEn: 'Order Pending', labelHi: 'ऑर्डर लंबित', icon: AlertCircle, color: '#d97706', bg: '#fffbeb' },
  { key: 'paymentPending', labelEn: 'Payment Pending', labelHi: 'भुगतान लंबित', icon: DollarSign, color: '#dc2626', bg: '#fef2f2' },
  { key: 'paymentCompleted', labelEn: 'Payment Completed', labelHi: 'भुगतान पूर्ण', icon: CheckCircle2, color: '#16a34a', bg: '#f0fdf4' },
  { key: 'advancePaid', labelEn: 'Advance Paid', labelHi: 'अग्रिम भुगतान', icon: TrendingUp, color: '#7c3aed', bg: '#f5f3ff' },
  { key: 'onTheWay', labelEn: 'On the Way', labelHi: 'रास्ते में', icon: Truck, color: '#0891b2', bg: '#ecfeff' },
  { key: 'delivered', labelEn: 'Delivered', labelHi: 'डिलीवर हुआ', icon: CheckCircle2, color: '#15803d', bg: '#f0fdf4' },
  { key: 'cancelled', labelEn: 'Cancelled', labelHi: 'रद्द', icon: XCircle, color: '#6b7280', bg: '#f9fafb' },
  { key: 'failed', labelEn: 'Failed', labelHi: 'विफल', icon: XCircle, color: '#dc2626', bg: '#fef2f2' },
];

const BAR_HEIGHT = 140;

export default function Analytics() {
  const { lang } = useLang();
  const navigate = useNavigate();
  const data = analyticsData;

  const maxCount = Math.max(...data.monthlyOrders.map(m => m.count), 1);
  const maxRevenue = Math.max(...data.monthlyOrders.map(m => m.revenue), 1);

  return (
    <div className="animate-fade-in" style={{ paddingBottom: '64px', maxWidth: '1000px', margin: '0 auto' }}>

      {/* Header */}
      <div style={{ marginBottom: '32px' }}>
        <h1 style={{ marginBottom: '4px' }}>{lang === 'en' ? 'Analytics Dashboard' : 'विश्लेषण डैशबोर्ड'}</h1>
        <p style={{ margin: 0 }}>
          {lang === 'en' ? 'Overview of your orders and payments.' : 'आपके ऑर्डर और भुगतान का अवलोकन।'}
        </p>
      </div>

      {/* KPI Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '12px', marginBottom: '40px' }}>
        {KPI_CARDS.map(card => {
          const Icon = card.icon;
          const value = data[card.key] ?? 0;
          return (
            <div
              key={card.key}
              onClick={() => navigate('/orders')}
              style={{
                backgroundColor: card.bg,
                border: `1px solid ${card.color}22`,
                borderRadius: 'var(--radius-md)',
                padding: '18px 16px',
                cursor: 'pointer',
                transition: 'transform 0.15s, box-shadow 0.15s'
              }}
              onMouseOver={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = 'var(--shadow-md)'; }}
              onMouseOut={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = 'none'; }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                <Icon size={20} color={card.color} />
              </div>
              <div style={{ fontSize: '2rem', fontWeight: '800', color: card.color, lineHeight: 1, marginBottom: '6px' }}>{value}</div>
              <div style={{ fontSize: '0.78rem', fontWeight: '600', color: '#6b7280' }}>
                {lang === 'en' ? card.labelEn : card.labelHi}
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>

        {/* Orders Bar Chart */}
        <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '24px' }}>
            <BarChart2 size={18} color="var(--text-muted)" />
            <h3 style={{ fontSize: '1rem', margin: 0 }}>{lang === 'en' ? 'Monthly Orders' : 'मासिक ऑर्डर'}</h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '12px', height: `${BAR_HEIGHT}px` }}>
            {data.monthlyOrders.map((m, i) => {
              const barH = maxCount > 0 ? Math.max((m.count / maxCount) * BAR_HEIGHT, m.count > 0 ? 8 : 0) : 0;
              return (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', height: '100%', justifyContent: 'flex-end' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: '700', color: m.count > 0 ? 'var(--text-main)' : 'transparent' }}>{m.count}</span>
                  <div style={{ width: '100%', backgroundColor: m.count > 0 ? '#0f172a' : '#e5e7eb', borderRadius: '4px 4px 0 0', height: `${barH}px`, transition: 'height 0.4s ease' }} />
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '500' }}>{m.month}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Revenue Chart */}
        <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '24px' }}>
            <TrendingUp size={18} color="var(--text-muted)" />
            <h3 style={{ fontSize: '1rem', margin: 0 }}>{lang === 'en' ? 'Monthly Revenue (₹)' : 'मासिक राजस्व (₹)'}</h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '12px', height: `${BAR_HEIGHT}px` }}>
            {data.monthlyOrders.map((m, i) => {
              const barH = maxRevenue > 0 ? Math.max((m.revenue / maxRevenue) * BAR_HEIGHT, m.revenue > 0 ? 8 : 0) : 0;
              return (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', height: '100%', justifyContent: 'flex-end' }}>
                  <span style={{ fontSize: '0.65rem', fontWeight: '700', color: m.revenue > 0 ? 'var(--text-main)' : 'transparent' }}>
                    {m.revenue > 0 ? `₹${(m.revenue / 1000).toFixed(0)}k` : ''}
                  </span>
                  <div style={{ width: '100%', backgroundColor: m.revenue > 0 ? '#2563eb' : '#e5e7eb', borderRadius: '4px 4px 0 0', height: `${barH}px`, transition: 'height 0.4s ease' }} />
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '500' }}>{m.month}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Payment Status Pie-like Summary */}
        <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '24px' }}>
          <h3 style={{ fontSize: '1rem', margin: '0 0 20px' }}>{lang === 'en' ? 'Payment Summary' : 'भुगतान सारांश'}</h3>
          {[
            { labelEn: 'Payment Completed', labelHi: 'भुगतान पूर्ण', value: data.paymentCompleted, color: '#16a34a' },
            { labelEn: 'Advance Paid', labelHi: 'अग्रिम भुगतान', value: data.advancePaid, color: '#7c3aed' },
            { labelEn: 'Payment Pending', labelHi: 'भुगतान लंबित', value: data.paymentPending, color: '#dc2626' },
          ].map((item, i) => (
            <div key={i} style={{ marginBottom: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '0.85rem' }}>
                <span style={{ fontWeight: '500' }}>{lang === 'en' ? item.labelEn : item.labelHi}</span>
                <span style={{ fontWeight: '700', color: item.color }}>{item.value}</span>
              </div>
              <div style={{ height: '6px', backgroundColor: '#f3f4f6', borderRadius: '999px', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${data.totalOrders > 0 ? (item.value / data.totalOrders) * 100 : 0}%`, backgroundColor: item.color, borderRadius: '999px', transition: 'width 0.6s ease' }} />
              </div>
            </div>
          ))}
        </div>

        {/* Order Status Summary */}
        <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '24px' }}>
          <h3 style={{ fontSize: '1rem', margin: '0 0 20px' }}>{lang === 'en' ? 'Order Status Breakdown' : 'ऑर्डर स्थिति विवरण'}</h3>
          {[
            { labelEn: 'Delivered', labelHi: 'डिलीवर हुआ', value: data.delivered, color: '#16a34a' },
            { labelEn: 'In Progress', labelHi: 'प्रक्रियाधीन', value: data.inProgress, color: '#2563eb' },
            { labelEn: 'On the Way', labelHi: 'रास्ते में', value: data.onTheWay, color: '#0891b2' },
            { labelEn: 'Cancelled', labelHi: 'रद्द', value: data.cancelled, color: '#6b7280' },
            { labelEn: 'Failed', labelHi: 'विफल', value: data.failed, color: '#dc2626' },
          ].map((item, i) => (
            <div key={i} style={{ marginBottom: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '0.85rem' }}>
                <span style={{ fontWeight: '500' }}>{lang === 'en' ? item.labelEn : item.labelHi}</span>
                <span style={{ fontWeight: '700', color: item.color }}>{item.value}</span>
              </div>
              <div style={{ height: '6px', backgroundColor: '#f3f4f6', borderRadius: '999px', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${data.totalOrders > 0 ? (item.value / data.totalOrders) * 100 : 0}%`, backgroundColor: item.color, borderRadius: '999px', transition: 'width 0.6s ease' }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
