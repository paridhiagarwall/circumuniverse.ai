import { useParams, useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { demoOrders } from '../data/demo';
import Button from '../components/ui/Button';
import { Receipt, PhoneCall, MapPin, Calendar, CheckCircle2, Circle } from 'lucide-react';

export default function OrderDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lang, t } = useLang();

  const order = demoOrders.find(o => o.id === id);

  if (!order) return <div style={{ padding: '24px' }}>Order not found</div>;

  const statusColors = {
    'Delivered': { bg: '#f0fdf4', text: '#15803d' },
    'Processing': { bg: '#eff6ff', text: '#1d4ed8' },
    'Pending': { bg: '#fef3c7', text: '#92400e' },
  };
  const sc = statusColors[order.status] || statusColors['Pending'];

  return (
    <div className="animate-fade-in" style={{ maxWidth: '800px', margin: '0 auto', paddingBottom: '60px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
          <h1 style={{ marginBottom: '4px' }}>{order.id}</h1>
          <p style={{ margin: 0, fontSize: '0.875rem' }}>
            {lang === 'en' ? 'Placed on' : 'दिनांक'} {order.date}
          </p>
        </div>
        <span style={{ backgroundColor: sc.bg, color: sc.text, padding: '6px 14px', borderRadius: 'var(--radius-full)', fontWeight: '700', fontSize: '0.875rem' }}>
          {lang === 'en' ? order.status : order.statusHi}
        </span>
      </div>

      {/* Tracking Timeline */}
      <div style={{ backgroundColor: 'var(--surface-color)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '24px', marginBottom: '16px' }}>
        <h3 style={{ marginBottom: '20px' }}>{lang === 'en' ? 'Order Tracking' : 'ऑर्डर ट्रैकिंग'}</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
          {order.timeline.map((step, idx) => (
            <div key={idx} style={{ display: 'flex', gap: '16px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{ color: step.done ? '#22c55e' : 'var(--border-color)' }}>
                  {step.done ? <CheckCircle2 size={22} /> : <Circle size={22} />}
                </div>
                {idx < order.timeline.length - 1 && (
                  <div style={{ width: '2px', height: '28px', backgroundColor: order.timeline[idx + 1].done ? '#22c55e' : 'var(--border-color)', margin: '4px 0' }} />
                )}
              </div>
              <div style={{ paddingBottom: idx < order.timeline.length - 1 ? '28px' : '0', paddingTop: '1px' }}>
                <p style={{ fontWeight: step.done ? '600' : '400', color: step.done ? 'var(--text-main)' : 'var(--text-muted)', margin: '0 0 2px' }}>
                  {lang === 'en' ? step.label : step.labelHi}
                </p>
                {step.date && <p style={{ fontSize: '0.8rem', margin: 0 }}>{step.date}</p>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Delivery Info */}
      <div style={{ backgroundColor: 'var(--surface-color)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '20px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
            <Calendar size={18} color="var(--text-muted)" style={{ marginTop: '2px', flexShrink: 0 }} />
            <div>
              <p style={{ fontSize: '0.75rem', margin: '0 0 2px' }}>{lang === 'en' ? 'Delivery Date' : 'डिलीवरी तारीख'}</p>
              <p style={{ fontWeight: '600', margin: 0, color: 'var(--text-main)' }}>{order.deliveryDate}</p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
            <MapPin size={18} color="var(--text-muted)" style={{ marginTop: '2px', flexShrink: 0 }} />
            <div>
              <p style={{ fontSize: '0.75rem', margin: '0 0 2px' }}>SNE GET</p>
              <p style={{ fontWeight: '600', margin: 0, color: 'var(--text-main)' }}>{order.sneGet}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Items */}
      <div style={{ backgroundColor: 'var(--surface-color)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '20px', marginBottom: '16px' }}>
        <h3 style={{ marginBottom: '16px' }}>{t('productDetails')}</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {order.items.map((item, idx) => (
            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: idx !== order.items.length - 1 ? '12px' : '0', borderBottom: idx !== order.items.length - 1 ? '1px dashed var(--border-color)' : 'none' }}>
              <div>
                <p style={{ fontWeight: '500', margin: '0 0 2px' }}>{lang === 'en' ? item.nameEn : item.nameHi}</p>
                <p style={{ fontSize: '0.8rem', margin: 0 }}>{item.catName} &bull; {item.subcatName} &bull; Qty: {item.qty}</p>
              </div>
              <p style={{ fontWeight: '600', margin: 0, whiteSpace: 'nowrap' }}>
                ₹{(item.price * item.qty).toLocaleString('en-IN')}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Payment Summary */}
      <div style={{ backgroundColor: 'var(--surface-color)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '20px', marginBottom: '24px' }}>
        <h3 style={{ marginBottom: '16px' }}>{lang === 'en' ? 'Payment Summary' : 'भुगतान सारांश'}</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>{lang === 'en' ? 'Order Total' : 'कुल राशि'}</span>
            <span style={{ fontWeight: '600' }}>₹{order.total.toLocaleString('en-IN')}</span>
          </div>
          {order.advance > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>{t('advancePayment')}</span>
              <span style={{ fontWeight: '600', color: '#16a34a' }}>- ₹{order.advance.toLocaleString('en-IN')}</span>
            </div>
          )}
          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '8px', marginTop: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: '700', fontSize: '1.1rem' }}>{lang === 'en' ? 'Balance Due' : 'शेष राशि'}</span>
            <span style={{ fontWeight: '800', fontSize: '1.25rem' }}>₹{(order.total - order.advance).toLocaleString('en-IN')}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>{lang === 'en' ? 'Payment Method' : 'भुगतान विधि'}</span>
            <span style={{ fontWeight: '500' }}>{order.paymentMethod}</span>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <Button fullWidth size="lg" icon={Receipt} onClick={() => navigate(`/invoice/${order.id}`)}>
          {t('invoice')}
        </Button>
        <Button fullWidth size="lg" variant="outline" icon={PhoneCall}>
          {t('contactSupport')}
        </Button>
      </div>
    </div>
  );
}
