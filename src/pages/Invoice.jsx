import { useParams, useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { demoOrders } from '../data/demo';
import { ArrowLeft, Download, Printer } from 'lucide-react';

const STATUS_COLORS = {
  'Paid': { bg: '#f0fdf4', text: '#15803d' },
  'Partially Paid': { bg: '#fffbeb', text: '#92400e' },
  'Payment Due': { bg: '#fef2f2', text: '#dc2626' },
};

export default function Invoice() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lang, t } = useLang();

  const order = demoOrders.find(o => o.id === id);
  if (!order) return <div style={{ padding: '24px' }}>Invoice not found</div>;

  const paymentCfg = STATUS_COLORS[order.paymentStatus] || STATUS_COLORS['Payment Due'];
  const subtotal = order.total;
  const gstAmount = order.gstAmount || 0;
  const grandTotal = subtotal + gstAmount;
  const balanceDue = grandTotal - order.advance;

  return (
    <div style={{ padding: '24px 16px', backgroundColor: '#f9fafb', minHeight: '100vh' }} className="animate-fade-in">

      {/* Top Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: '800px', margin: '0 auto 20px' }}>
        <button onClick={() => navigate(-1)} style={{ padding: '8px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '500' }}>
          <ArrowLeft size={18} /> {lang === 'en' ? 'Back' : 'वापस'}
        </button>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button style={{ color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '500', fontSize: '0.875rem' }}>
            <Printer size={16} /> {lang === 'en' ? 'Print' : 'प्रिंट'}
          </button>
          <button style={{ color: 'white', backgroundColor: 'var(--primary-color)', padding: '7px 16px', borderRadius: 'var(--radius-full)', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', fontSize: '0.875rem' }}>
            <Download size={16} /> {lang === 'en' ? 'Download' : 'डाउनलोड'}
          </button>
        </div>
      </div>

      {/* Invoice Card */}
      <div style={{ maxWidth: '800px', margin: '0 auto', backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-sm)', overflow: 'hidden' }}>

        {/* Header */}
        <div style={{ padding: '28px 32px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 style={{ fontSize: '2.5rem', fontWeight: '800', color: 'var(--primary-color)', letterSpacing: '-2px', lineHeight: 1, margin: 0 }}>SNE</h1>
            <p style={{ color: 'var(--text-muted)', marginTop: '6px', fontSize: '0.875rem' }}>B2B Sourcing Platform · India</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '600', letterSpacing: '0.08em', textTransform: 'uppercase', margin: '0 0 4px' }}>Invoice</p>
            <h2 style={{ fontSize: '1.25rem', fontWeight: '700', margin: '0 0 8px' }}>{order.id}</h2>
            <span style={{ backgroundColor: paymentCfg.bg, color: paymentCfg.text, padding: '4px 12px', borderRadius: '999px', fontSize: '0.8rem', fontWeight: '700' }}>
              {lang === 'en' ? order.paymentStatus : order.paymentStatusHi}
            </span>
          </div>
        </div>

        {/* Meta Grid */}
        <div style={{ padding: '24px 32px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '20px', backgroundColor: '#fafafa', borderBottom: '1px solid var(--border-color)' }}>
          <div>
            <p style={{ fontSize: '0.7rem', textTransform: 'uppercase', fontWeight: '700', color: 'var(--text-muted)', letterSpacing: '0.05em', marginBottom: '8px' }}>Bill To</p>
            <p style={{ fontWeight: '600', margin: '0 0 3px' }}>Rahul Sharma</p>
            <p style={{ fontSize: '0.85rem', margin: '0 0 2px' }}>+91 98765 43210</p>
            <p style={{ fontSize: '0.85rem', margin: 0, color: 'var(--text-muted)' }}>Village Rampur, Karnal</p>
          </div>
          <div>
            <p style={{ fontSize: '0.7rem', textTransform: 'uppercase', fontWeight: '700', color: 'var(--text-muted)', letterSpacing: '0.05em', marginBottom: '8px' }}>Order Info</p>
            <p style={{ fontSize: '0.85rem', margin: '0 0 4px' }}><span style={{ color: 'var(--text-muted)' }}>Date: </span><strong>{order.date}</strong></p>
            <p style={{ fontSize: '0.85rem', margin: '0 0 4px' }}><span style={{ color: 'var(--text-muted)' }}>Delivery: </span><strong>{order.deliveryDate}</strong></p>
            <p style={{ fontSize: '0.85rem', margin: 0 }}><span style={{ color: 'var(--text-muted)' }}>Method: </span><strong>{order.paymentMethod}</strong></p>
          </div>
          <div>
            <p style={{ fontSize: '0.7rem', textTransform: 'uppercase', fontWeight: '700', color: 'var(--text-muted)', letterSpacing: '0.05em', marginBottom: '8px' }}>Reference</p>
            <p style={{ fontSize: '0.85rem', margin: '0 0 4px' }}><span style={{ color: 'var(--text-muted)' }}>SNE GET: </span><strong>{order.sneGet}</strong></p>
            <p style={{ fontSize: '0.85rem', margin: '0 0 4px' }}><span style={{ color: 'var(--text-muted)' }}>Type: </span><strong>{order.orderType === 'now' ? '⚡ Immediate' : '🕐 Scheduled'}</strong></p>
            {order.gstNumber && (
              <p style={{ fontSize: '0.85rem', margin: 0 }}><span style={{ color: 'var(--text-muted)' }}>GSTIN: </span><strong>{order.gstNumber}</strong></p>
            )}
          </div>
        </div>

        {/* Line Items Table */}
        <div style={{ padding: '24px 32px', borderBottom: '1px solid var(--border-color)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: '#f3f4f6' }}>
                <th style={{ textAlign: 'left', padding: '10px 14px', fontSize: '0.8rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>Description</th>
                <th style={{ textAlign: 'center', padding: '10px 14px', fontSize: '0.8rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>Qty</th>
                <th style={{ textAlign: 'right', padding: '10px 14px', fontSize: '0.8rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>Unit ₹</th>
                <th style={{ textAlign: 'right', padding: '10px 14px', fontSize: '0.8rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '14px' }}>
                    <p style={{ fontWeight: '500', margin: '0 0 3px' }}>{lang === 'en' ? item.nameEn : item.nameHi}</p>
                    {item.catName && <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>{item.catName} › {item.subcatName}</p>}
                  </td>
                  <td style={{ padding: '14px', textAlign: 'center', fontWeight: '500' }}>{item.qty}</td>
                  <td style={{ padding: '14px', textAlign: 'right' }}>₹{(item.price || 0).toLocaleString('en-IN')}</td>
                  <td style={{ padding: '14px', textAlign: 'right', fontWeight: '600' }}>₹{((item.price || 0) * item.qty).toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div style={{ padding: '24px 32px', display: 'flex', justifyContent: 'flex-end' }}>
          <div style={{ width: '280px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
              <span style={{ color: 'var(--text-muted)' }}>{lang === 'en' ? 'Subtotal' : 'उप-कुल'}</span>
              <span style={{ fontWeight: '500' }}>₹{subtotal.toLocaleString('en-IN')}</span>
            </div>

            {gstAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>GST @ 18%</span>
                <span style={{ fontWeight: '500', color: '#6b7280' }}>₹{gstAmount.toLocaleString('en-IN')}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.1rem', fontWeight: '700', borderTop: '1px solid var(--border-color)', paddingTop: '8px' }}>
              <span>{lang === 'en' ? 'Grand Total' : 'कुल योग'}</span>
              <span>₹{grandTotal.toLocaleString('en-IN')}</span>
            </div>

            {order.advance > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', color: '#16a34a' }}>
                <span>{lang === 'en' ? 'Advance Paid' : 'अग्रिम भुगतान'}</span>
                <span style={{ fontWeight: '600' }}>- ₹{order.advance.toLocaleString('en-IN')}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.2rem', fontWeight: '800', backgroundColor: '#0f172a', color: 'white', padding: '12px 16px', borderRadius: 'var(--radius-sm)', marginTop: '4px' }}>
              <span>{lang === 'en' ? 'Balance Due' : 'शेष राशि'}</span>
              <span>₹{balanceDue.toLocaleString('en-IN')}</span>
            </div>
          </div>
        </div>

        {/* Footer Note */}
        <div style={{ padding: '16px 32px 24px', borderTop: '1px solid var(--border-color)', textAlign: 'center' }}>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>
            {lang === 'en' ? 'Thank you for your business. For queries contact: support@sne.in | +91 98765 43210' : 'आपके व्यापार के लिए धन्यवाद। संपर्क: support@sne.in | +91 98765 43210'}
          </p>
        </div>

      </div>
    </div>
  );
}
