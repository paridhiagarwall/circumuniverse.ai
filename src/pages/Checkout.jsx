import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import { indianStates, GST_RATE } from '../data/demo';
import { Info } from 'lucide-react';

// Min delivery date = today (no past dates)
function getTodayStr() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().split('T')[0];
}

// Earliest delivery = tomorrow
function getTomorrowStr() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}

function PaymentOption({ value, selected, onChange, label, sub }) {
  return (
    <label style={{
      display: 'flex', alignItems: 'flex-start', gap: '12px',
      padding: '14px 16px',
      border: `2px solid ${selected ? 'var(--primary-color)' : 'var(--border-color)'}`,
      borderRadius: 'var(--radius-md)', cursor: 'pointer',
      backgroundColor: selected ? '#f9fafb' : 'white',
      transition: 'border-color 0.15s'
    }}>
      <input type="radio" name="payment" value={value} checked={selected} onChange={onChange}
        style={{ width: '18px', height: '18px', marginTop: '2px', flexShrink: 0 }} />
      <div>
        <span style={{ fontWeight: '600', display: 'block' }}>{label}</span>
        {sub && <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{sub}</span>}
      </div>
    </label>
  );
}

function SectionTitle({ children }) {
  return (
    <h2 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '14px', marginTop: '28px', paddingBottom: '8px', borderBottom: '1px solid var(--border-color)' }}>
      {children}
    </h2>
  );
}

export default function Checkout() {
  const { lang, t } = useLang();
  const { getEstimatedTotal, cart, nowCart, laterCart, clearCart, orderType } = useCart();
  const navigate = useNavigate();

  const activeCart = orderType === 'now' ? nowCart : laterCart;
  const subtotal = getEstimatedTotal(orderType);

  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    name: '', mobile: '', village: '', district: '', state: '', pincode: '', address: '',
    sneGet: '', deliveryDate: getTomorrowStr(),
    paymentMethod: orderType === 'now' ? 'pay_now' : 'pay_later',
    gstNumber: '', applyGst: false
  });

  const handleChange = (e, field) => setFormData(prev => ({ ...prev, [field]: e.target.value }));
  const handleToggle = (field) => setFormData(prev => ({ ...prev, [field]: !prev[field] }));

  // GST calculation
  const gstAmount = formData.applyGst && formData.gstNumber.trim().length >= 15
    ? Math.round(subtotal * GST_RATE)
    : 0;
  const total = subtotal + gstAmount;
  const advance = Math.round(total * 0.2);
  const payableNow = formData.paymentMethod === 'advance' ? advance
    : formData.paymentMethod === 'pay_now' ? total : 0;

  const handleNext = (e) => { e.preventDefault(); setStep(2); window.scrollTo(0, 0); };
  const handlePlaceOrder = () => { clearCart(orderType); navigate('/order-confirmation'); };

  // ── STEP 2: REVIEW ───────────────────────────────────────────
  if (step === 2) {
    return (
      <div className="animate-fade-in" style={{ maxWidth: '600px', margin: '0 auto', paddingBottom: '48px' }}>
        <h1 style={{ marginBottom: '24px' }}>{lang === 'en' ? 'Review & Confirm' : 'समीक्षा और पुष्टि'}</h1>

        {/* Delivery */}
        <div style={{ backgroundColor: 'var(--surface-color)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '20px', marginBottom: '14px' }}>
          <h3 style={{ marginBottom: '12px' }}>{t('deliveryDetails')}</h3>
          {[
            [t('name'), formData.name],
            [t('mobile'), formData.mobile],
            ['SNE GET', formData.sneGet],
            [t('address'), `${formData.village}, ${formData.district}, ${formData.state} — ${formData.pincode}`],
            ...(orderType === 'later' ? [[lang === 'en' ? 'Delivery Date' : 'डिलीवरी तारीख', formData.deliveryDate]] : [])
          ].map(([k, v]) => (
            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', marginBottom: '8px' }}>
              <span style={{ color: 'var(--text-muted)', minWidth: '120px' }}>{k}</span>
              <span style={{ fontWeight: '500', textAlign: 'right' }}>{v}</span>
            </div>
          ))}
        </div>

        {/* Items */}
        <div style={{ backgroundColor: 'var(--surface-color)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '20px', marginBottom: '14px' }}>
          <h3 style={{ marginBottom: '12px' }}>{lang === 'en' ? 'Items' : 'आइटम'}</h3>
          {activeCart.map((item, idx) => {
            const name = item.type === 'custom' ? item.name : (lang === 'en' ? item.nameEn : item.nameHi);
            return (
              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', marginBottom: '8px' }}>
                <span style={{ flex: 1, color: 'var(--text-muted)' }}>{name} × {item.qty}</span>
                <span style={{ fontWeight: '500' }}>{item.price ? `₹${(item.price * item.qty).toLocaleString('en-IN')}` : '--'}</span>
              </div>
            );
          })}
          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '10px', marginTop: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', marginBottom: '6px' }}>
              <span>{lang === 'en' ? 'Subtotal' : 'उप-कुल'}</span>
              <span style={{ fontWeight: '500' }}>₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            {gstAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', marginBottom: '6px' }}>
                <span>GST (18%) — {formData.gstNumber}</span>
                <span style={{ fontWeight: '500', color: '#6b7280' }}>₹{gstAmount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '700', fontSize: '1.1rem', marginTop: '4px' }}>
              <span>{lang === 'en' ? 'Grand Total' : 'कुल योग'}</span>
              <span>₹{total.toLocaleString('en-IN')}</span>
            </div>
          </div>
        </div>

        {/* Payment */}
        <div style={{ backgroundColor: 'var(--surface-color)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '20px', marginBottom: '28px' }}>
          <h3 style={{ marginBottom: '12px' }}>{lang === 'en' ? 'Payment' : 'भुगतान'}</h3>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', marginBottom: '4px' }}>
            <span style={{ color: 'var(--text-muted)' }}>{lang === 'en' ? 'Method' : 'विधि'}</span>
            <span style={{ fontWeight: '500' }}>
              {formData.paymentMethod === 'pay_now' ? (lang === 'en' ? 'Pay Now (Full)' : 'अभी पूरा भुगतान') : formData.paymentMethod === 'advance' ? `Advance 20% — ₹${advance.toLocaleString('en-IN')}` : (lang === 'en' ? 'Pay on Delivery' : 'डिलीवरी पर भुगतान')}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '700', fontSize: '1.1rem', marginTop: '10px', borderTop: '1px solid var(--border-color)', paddingTop: '10px' }}>
            <span>{lang === 'en' ? 'Pay Now' : 'अभी भुगतान'}</span>
            <span>₹{payableNow.toLocaleString('en-IN')}</span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <Button fullWidth variant="outline" onClick={() => { setStep(1); window.scrollTo(0, 0); }}>
            ← {lang === 'en' ? 'Edit' : 'संपादित करें'}
          </Button>
          <Button fullWidth size="lg" onClick={handlePlaceOrder}>
            {t('placeOrder')}
          </Button>
        </div>
      </div>
    );
  }

  // ── STEP 1: DETAILS ──────────────────────────────────────────
  return (
    <div className="animate-fade-in" style={{ maxWidth: '600px', margin: '0 auto', paddingBottom: '48px' }}>
      <h1 style={{ marginBottom: '6px' }}>{t('checkout')}</h1>
      <p style={{ marginBottom: '4px' }}>
        {activeCart.length} {lang === 'en' ? 'item(s)' : 'आइटम'} &bull; {lang === 'en' ? 'Subtotal' : 'उप-कुल'}: ₹{subtotal.toLocaleString('en-IN')}
      </p>
      <div style={{ display: 'inline-block', backgroundColor: orderType === 'now' ? '#f0f9ff' : '#f9fafb', border: `1px solid ${orderType === 'now' ? '#bae6fd' : 'var(--border-color)'}`, padding: '3px 10px', borderRadius: '999px', fontSize: '0.8rem', fontWeight: '600', marginBottom: '20px', color: orderType === 'now' ? '#0284c7' : 'var(--text-muted)' }}>
        {orderType === 'now' ? '⚡ Order Now' : '🕐 Order for Later'}
      </div>

      <form onSubmit={handleNext}>
        {/* SNE GET */}
        <SectionTitle>SNE GET ID</SectionTitle>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', padding: '10px 14px', borderRadius: 'var(--radius-sm)', marginBottom: '12px' }}>
          <Info size={16} color="#d97706" style={{ flexShrink: 0, marginTop: '2px' }} />
          <p style={{ fontSize: '0.8rem', color: '#92400e', margin: 0 }}>
            {lang === 'en' ? 'Your SNE GET ID is provided by your local SNE field agent.' : 'आपका SNE GET ID आपके स्थानीय SNE फील्ड एजेंट द्वारा दिया जाता है।'}
          </p>
        </div>
        <Input label="SNE GET ID" value={formData.sneGet} onChange={e => handleChange(e, 'sneGet')} placeholder="e.g., SNE-GET-1234" required />

        {/* Delivery Schedule */}
        {orderType === 'later' && (
          <>
            <SectionTitle>{lang === 'en' ? 'Delivery Schedule' : 'डिलीवरी शेड्यूल'}</SectionTitle>
            <Input
              type="date"
              label={lang === 'en' ? 'Requested Delivery Date' : 'अनुरोधित डिलीवरी तारीख'}
              value={formData.deliveryDate}
              min={getTomorrowStr()}
              onChange={e => handleChange(e, 'deliveryDate')}
              required
            />
            <p style={{ fontSize: '0.78rem', marginTop: '-10px', marginBottom: '12px', color: 'var(--text-muted)' }}>
              {lang === 'en' ? '* Earliest available delivery date is tomorrow.' : '* उपलब्ध सबसे जल्दी डिलीवरी कल है।'}
            </p>
          </>
        )}

        {/* GST */}
        <SectionTitle>GST {lang === 'en' ? 'Details (Optional)' : 'विवरण (वैकल्पिक)'}</SectionTitle>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
          <span style={{ fontWeight: '500' }}>
            {lang === 'en' ? 'I have a GST Number' : 'मेरे पास GST नंबर है'}
          </span>
          <div
            onClick={() => handleToggle('applyGst')}
            style={{ width: '44px', height: '24px', borderRadius: '999px', backgroundColor: formData.applyGst ? 'var(--primary-color)' : '#d1d5db', position: 'relative', cursor: 'pointer', transition: 'background-color 0.2s' }}
          >
            <div style={{ position: 'absolute', top: '3px', left: formData.applyGst ? '23px' : '3px', width: '18px', height: '18px', borderRadius: '50%', backgroundColor: 'white', boxShadow: '0 1px 3px rgba(0,0,0,0.2)', transition: 'left 0.2s' }} />
          </div>
        </div>
        {formData.applyGst && (
          <>
            <Input
              label={lang === 'en' ? 'GST Number (15 characters)' : 'GST नंबर (15 अक्षर)'}
              value={formData.gstNumber}
              onChange={e => handleChange(e, 'gstNumber')}
              placeholder="e.g., 27AAPFU0939F1ZV"
              maxLength={15}
            />
            {formData.gstNumber.trim().length >= 15 && (
              <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', padding: '10px 14px', borderRadius: 'var(--radius-sm)', marginBottom: '12px', fontSize: '0.875rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span>{lang === 'en' ? 'Subtotal' : 'उप-कुल'}</span>
                  <span style={{ fontWeight: '500' }}>₹{subtotal.toLocaleString('en-IN')}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', color: '#15803d' }}>
                  <span>+ GST @ 18%</span>
                  <span style={{ fontWeight: '600' }}>₹{Math.round(subtotal * GST_RATE).toLocaleString('en-IN')}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '700', borderTop: '1px solid #bbf7d0', paddingTop: '6px', marginTop: '6px' }}>
                  <span>{lang === 'en' ? 'Total with GST' : 'GST सहित कुल'}</span>
                  <span>₹{(subtotal + Math.round(subtotal * GST_RATE)).toLocaleString('en-IN')}</span>
                </div>
              </div>
            )}
          </>
        )}

        {/* Payment */}
        <SectionTitle>{lang === 'en' ? 'Payment Option' : 'भुगतान विकल्प'}</SectionTitle>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '8px' }}>
          {orderType === 'now' && (
            <PaymentOption value="pay_now" selected={formData.paymentMethod === 'pay_now'} onChange={e => handleChange(e, 'paymentMethod')}
              label={`${lang === 'en' ? 'Pay Now' : 'अभी भुगतान करें'} — ₹${total.toLocaleString('en-IN')}`}
              sub={lang === 'en' ? 'UPI / Bank Transfer. Fastest processing.' : 'UPI / बैंक ट्रांसफर। सबसे तेज़।'}
            />
          )}
          <PaymentOption value="advance" selected={formData.paymentMethod === 'advance'} onChange={e => handleChange(e, 'paymentMethod')}
            label={`${lang === 'en' ? 'Advance (20%)' : 'अग्रिम (20%)'} — ₹${advance.toLocaleString('en-IN')} now`}
            sub={`${lang === 'en' ? 'Remaining' : 'शेष'} ₹${(total - advance).toLocaleString('en-IN')} ${lang === 'en' ? 'on delivery.' : 'डिलीवरी पर।'}`}
          />
          {orderType === 'later' && (
            <PaymentOption value="pay_later" selected={formData.paymentMethod === 'pay_later'} onChange={e => handleChange(e, 'paymentMethod')}
              label={lang === 'en' ? 'Pay on Delivery (Full)' : 'डिलीवरी पर भुगतान'}
              sub={lang === 'en' ? 'Full payment when goods arrive.' : 'सामान आने पर पूरा भुगतान।'}
            />
          )}
        </div>

        {/* Delivery Details */}
        <SectionTitle>{t('deliveryDetails')}</SectionTitle>
        <Input label={t('name')} value={formData.name} onChange={e => handleChange(e, 'name')} required />
        <Input type="tel" label={t('mobile')} value={formData.mobile} onChange={e => handleChange(e, 'mobile')} placeholder="10-digit mobile" required />
        <Input label={t('village')} value={formData.village} onChange={e => handleChange(e, 'village')} required />
        <div style={{ display: 'flex', gap: '12px' }}>
          <div style={{ flex: 1 }}><Input label={t('district')} value={formData.district} onChange={e => handleChange(e, 'district')} required /></div>
          <div style={{ flex: 1 }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', fontSize: '0.9rem' }}>
              {t('state')} <span style={{ color: 'var(--danger-color)' }}>*</span>
            </label>
            <select value={formData.state} onChange={e => handleChange(e, 'state')} required
              style={{ width: '100%', padding: '12px 14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', fontSize: '0.95rem', backgroundColor: 'white', marginBottom: '16px' }}
            >
              <option value="">{lang === 'en' ? 'Select State' : 'राज्य चुनें'}</option>
              {indianStates.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
        <Input type="number" label={t('pincode')} value={formData.pincode} onChange={e => handleChange(e, 'pincode')} placeholder="6-digit PIN" required />
        <Input label={t('address')} value={formData.address} onChange={e => handleChange(e, 'address')} multiline required />

        <div style={{ marginTop: '28px' }}>
          <Button fullWidth size="lg" type="submit">
            {lang === 'en' ? 'Continue to Review →' : 'समीक्षा करें →'}
          </Button>
        </div>
      </form>
    </div>
  );
}
