import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { demoOrders } from '../data/demo';
import { Package, ChevronRight, Clock, CheckCircle2 } from 'lucide-react';

const statusConfig = {
  'Processing': { bg: '#eff6ff', text: '#1d4ed8' },
  'Dispatched': { bg: '#f0fdf4', text: '#15803d' },
  'Delivered': { bg: '#f0fdf4', text: '#15803d' },
  'Pending': { bg: '#fef3c7', text: '#92400e' },
  'Cancelled': { bg: '#f3f4f6', text: '#374151' }
};

export default function MyOrders() {
  const { lang, t } = useLang();
  const navigate = useNavigate();

  return (
    <div className="animate-fade-in" style={{ maxWidth: '800px', margin: '0 auto', paddingBottom: '48px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h1>{t('orders')}</h1>
        <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
          {demoOrders.length} {lang === 'en' ? 'orders' : 'ऑर्डर'}
        </span>
      </div>

      {demoOrders.length === 0 ? (
        <div style={{ textAlign: 'center', marginTop: '80px' }}>
          <Package size={64} color="var(--border-color)" style={{ marginBottom: '16px' }} />
          <h2 style={{ marginBottom: '8px' }}>{lang === 'en' ? 'No Orders Yet' : 'अभी कोई ऑर्डर नहीं'}</h2>
          <p>{lang === 'en' ? 'Your past orders will appear here.' : 'आपके पिछले ऑर्डर यहाँ दिखेंगे।'}</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {demoOrders.map(order => {
            const cfg = statusConfig[order.status] || statusConfig['Pending'];
            const allDone = order.timeline.every(t => t.done);
            const lastDone = [...order.timeline].reverse().find(t => t.done);

            return (
              <div
                key={order.id}
                onClick={() => navigate(`/order/${order.id}`)}
                style={{
                  backgroundColor: 'var(--surface-color)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-color)',
                  cursor: 'pointer',
                  overflow: 'hidden',
                }}
                onMouseOver={e => e.currentTarget.style.boxShadow = 'var(--shadow-md)'}
                onMouseOut={e => e.currentTarget.style.boxShadow = 'none'}
              >
                <div style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                    <div style={{
                      width: '44px', height: '44px',
                      backgroundColor: cfg.bg,
                      borderRadius: '50%',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      {allDone ? <CheckCircle2 size={22} color={cfg.text} /> : <Package size={22} color={cfg.text} />}
                    </div>
                    <div>
                      <h3 style={{ fontSize: '1rem', marginBottom: '2px' }}>{order.id}</h3>
                      <p style={{ fontSize: '0.875rem', margin: '0 0 6px' }}>
                        {order.items.length} {lang === 'en' ? 'item(s)' : 'आइटम'} &bull; ₹{order.total.toLocaleString('en-IN')}
                      </p>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <span style={{
                          fontSize: '0.75rem', fontWeight: '600',
                          backgroundColor: cfg.bg, color: cfg.text,
                          padding: '2px 8px', borderRadius: '4px'
                        }}>
                          {lang === 'en' ? order.status : order.statusHi}
                        </span>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {order.orderType === 'now' ? '⚡' : '🕐'}
                          {lang === 'en' ? (order.orderType === 'now' ? ' Immediate' : ' Scheduled') : (order.orderType === 'now' ? ' तत्काल' : ' शेड्यूल्ड')}
                        </span>
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={20} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                </div>

                {/* Mini Progress Bar */}
                <div style={{ padding: '0 20px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0' }}>
                    {order.timeline.map((step, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                        <div style={{
                          width: '10px', height: '10px',
                          borderRadius: '50%',
                          backgroundColor: step.done ? '#22c55e' : 'var(--border-color)',
                          flexShrink: 0
                        }} />
                        {idx < order.timeline.length - 1 && (
                          <div style={{
                            flex: 1, height: '2px',
                            backgroundColor: order.timeline[idx + 1].done ? '#22c55e' : 'var(--border-color)'
                          }} />
                        )}
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
                    {order.timeline.map((step, idx) => (
                      <span key={idx} style={{ fontSize: '0.6rem', color: step.done ? 'var(--text-main)' : 'var(--text-muted)', fontWeight: step.done ? '600' : '400', textAlign: idx === 0 ? 'left' : idx === order.timeline.length - 1 ? 'right' : 'center', flex: 1 }}>
                        {lang === 'en' ? step.label : step.labelHi}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
