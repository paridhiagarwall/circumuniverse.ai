import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import Button from '../components/ui/Button';
import { Country, State, City } from 'country-state-city';
import { GST_RATE } from '../data/demo';
import {
  CheckCircle2, AlertCircle, Zap, Banknote, Landmark,
  ChevronLeft, ChevronRight, ArrowLeft
} from 'lucide-react';

function getTomorrowStr() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}

// ── Phone-length map (digits expected after country code) ──────────────────
const PHONE_LENGTHS = {
  in: 10, us: 10, gb: 10, ae: 9, au: 9, ca: 10,
  sg: 8, pk: 10, bd: 10, np: 10, lk: 9,
};

// ── Validators ──────────────────────────────────────────────────────────────
function makeValidators(countryIso) {
  const c = Country.getCountryByCode(countryIso) || { phonecode: '91', name: 'India' };
  return {
    name:      v => v.trim().length < 2 ? 'Min 2 characters required' : '',
    mobile:    v => {
      if (!v) return 'Phone number is required';
      const expected = PHONE_LENGTHS[countryIso?.toLowerCase()] || 7;
      const localDigits = v.replace(/\D/g, '');
      if (localDigits.length < expected)
        return `Enter ${expected}-digit number for ${c.name}`;
      return '';
    },
    country:   v => !v ? 'Please select your country' : '',
    state:     v => !v ? 'Please select your state' : '',
    city:      v => v.trim().length < 2 ? 'City / Town / Village is required' : '',
    pincode:   v => {
      const d = v.replace(/\D/g, '');
      if (!d) return 'PIN / ZIP code is required';
      if (d.length < 4) return 'Must be at least 4 digits';
      return '';
    },
    address:   v => v.trim().length < 5 ? 'Please enter a complete address' : '',
    gstNumber: v => {
      if (!v) return '';
      const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
      if (v.length < 15) return `${15 - v.length} more characters needed`;
      if (!gstRegex.test(v.toUpperCase())) return 'Invalid GST format (e.g. 27AAPFU0939F1ZV)';
      return '';
    },
  };
}

// ── Step Progress Bar ────────────────────────────────────────────────────────
function StepBar({ step, lang, onBack }) {
  const steps = lang === 'en'
    ? ['Payment & GST', 'Delivery Details', 'Review & Confirm']
    : ['भुगतान', 'डिलीवरी विवरण', 'समीक्षा'];
  return (
    <div style={{ marginBottom: '28px' }}>
      {/* Back arrow row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '20px' }}>
        {step > 1 && (
          <button onClick={onBack} style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-muted)', fontWeight: '600', fontSize: '0.85rem', padding: '4px 0' }}>
            <ArrowLeft size={16} /> {lang === 'en' ? 'Back' : 'वापस'}
          </button>
        )}
      </div>
      {/* Step dots */}
      <div style={{ display: 'flex', alignItems: 'center' }}>
        {steps.map((s, i) => {
          const idx = i + 1;
          const done = step > idx;
          const active = step === idx;
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', flex: i < steps.length - 1 ? 1 : 'none' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
                <div style={{
                  width: '34px', height: '34px', borderRadius: '50%',
                  backgroundColor: done ? '#16a34a' : active ? 'var(--primary-color)' : '#e5e7eb',
                  color: done || active ? 'white' : 'var(--text-muted)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontWeight: '800', fontSize: '0.85rem', transition: 'all 0.3s', flexShrink: 0,
                }}>
                  {done ? <CheckCircle2 size={17} /> : idx}
                </div>
                <span style={{ fontSize: '0.65rem', fontWeight: '600', whiteSpace: 'nowrap', color: active ? 'var(--primary-color)' : done ? '#16a34a' : 'var(--text-muted)' }}>
                  {s}
                </span>
              </div>
              {i < steps.length - 1 && (
                <div style={{ flex: 1, height: '2px', backgroundColor: done ? '#16a34a' : '#e5e7eb', margin: '0 6px', marginBottom: '18px', transition: 'background 0.3s' }} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Section Title ────────────────────────────────────────────────────────────
function SectionTitle({ children }) {
  return (
    <h2 style={{ fontSize: '0.95rem', fontWeight: '700', marginBottom: '14px', marginTop: '28px', paddingBottom: '8px', borderBottom: '2px solid var(--accent-light)', color: 'var(--primary-color)', display: 'flex', alignItems: 'center', gap: '6px' }}>
      {children}
    </h2>
  );
}

// ── Field Error ──────────────────────────────────────────────────────────────
function FieldError({ msg }) {
  if (!msg) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#dc2626', fontSize: '0.78rem', marginTop: '4px', marginBottom: '8px' }}>
      <AlertCircle size={13} /> {msg}
    </div>
  );
}

// ── Styled Select ─────────────────────────────────────────────────────────────
function StyledSelect({ label, value, onChange, onBlur, options, placeholder, error, touched, required }) {
  const isValid = touched && value && !error;
  const isError = touched && error;
  return (
    <div style={{ marginBottom: '16px' }}>
      <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '0.875rem', color: 'var(--text-main)' }}>
        {label} {required && <span style={{ color: '#dc2626' }}>*</span>}
      </label>
      <select
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        style={{
          width: '100%', padding: '11px 14px', borderRadius: 'var(--radius-md)', fontSize: '0.9rem',
          border: `1.5px solid ${isError ? '#dc2626' : isValid ? '#16a34a' : 'var(--border-color)'}`,
          backgroundColor: 'white', fontFamily: 'inherit', outline: 'none', cursor: 'pointer',
          boxShadow: isError ? '0 0 0 2px #fecaca' : isValid ? '0 0 0 2px #bbf7d0' : 'none',
        }}
      >
        <option value="">{placeholder}</option>
        {options.map(o => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <FieldError msg={isError ? error : ''} />
    </div>
  );
}

// ── Inline Input ─────────────────────────────────────────────────────────────
function Field({ label, value, onChange, onBlur, placeholder, error, touched, required, type = 'text', maxLength, note, style: extraStyle }) {
  const isValid = touched && value && !error;
  const isError = touched && error;
  return (
    <div style={{ marginBottom: '16px' }}>
      <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '0.875rem', color: 'var(--text-main)' }}>
        {label} {required && <span style={{ color: '#dc2626' }}>*</span>}
        {note && <span style={{ fontSize: '0.72rem', fontWeight: '400', color: 'var(--text-muted)', marginLeft: '6px' }}>{note}</span>}
      </label>
      {type === 'textarea' ? (
        <textarea
          value={value} onChange={onChange} onBlur={onBlur} placeholder={placeholder} maxLength={maxLength} rows={3}
          style={{ width: '100%', padding: '11px 14px', borderRadius: 'var(--radius-md)', fontSize: '0.9rem', fontFamily: 'inherit', resize: 'vertical', border: `1.5px solid ${isError ? '#dc2626' : isValid ? '#16a34a' : 'var(--border-color)'}`, outline: 'none', boxShadow: isError ? '0 0 0 2px #fecaca' : isValid ? '0 0 0 2px #bbf7d0' : 'none', ...extraStyle }}
        />
      ) : (
        <input
          type={type} value={value} onChange={onChange} onBlur={onBlur} placeholder={placeholder} maxLength={maxLength}
          style={{ width: '100%', padding: '11px 14px', borderRadius: 'var(--radius-md)', fontSize: '0.9rem', fontFamily: 'inherit', border: `1.5px solid ${isError ? '#dc2626' : isValid ? '#16a34a' : 'var(--border-color)'}`, outline: 'none', boxShadow: isError ? '0 0 0 2px #fecaca' : isValid ? '0 0 0 2px #bbf7d0' : 'none', ...extraStyle }}
        />
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <FieldError msg={isError ? error : ''} />
        {maxLength && <span style={{ fontSize: '0.7rem', color: value?.length === maxLength ? '#16a34a' : 'var(--text-muted)', fontWeight: '600', marginLeft: 'auto', marginTop: '4px' }}>{value?.length || 0}/{maxLength}</span>}
      </div>
    </div>
  );
}

// ── Payment Card ─────────────────────────────────────────────────────────────
function PaymentCard({ value, selected, onSelect, icon: Icon, labelEn, labelHi, amountLine, subEn, subHi, accentColor, lang }) {
  return (
    <button type="button" onClick={() => onSelect(value)} style={{
      width: '100%', textAlign: 'left', cursor: 'pointer', padding: '18px 16px',
      border: `2px solid ${selected ? 'var(--accent-color)' : 'var(--border-color)'}`,
      borderRadius: 'var(--radius-md)',
      backgroundColor: selected ? 'white' : 'var(--bg-color)',
      transition: 'all 0.2s',
      boxShadow: selected ? '0 8px 24px rgba(139, 92, 246, 0.2)' : 'none',
      position: 'relative', overflow: 'hidden'
    }}>
      {selected && <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '4px', background: 'var(--accent-gradient)' }} />}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
        <div style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-sm)', background: selected ? 'var(--accent-gradient)' : '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'background 0.2s' }}>
          <Icon size={20} color={selected ? 'white' : 'var(--text-muted)'} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: '700', fontSize: '0.9rem', color: selected ? accentColor : 'var(--text-main)', marginBottom: '2px' }}>
            {lang === 'en' ? labelEn : labelHi}
          </div>
          {amountLine && <div style={{ fontWeight: '800', fontSize: '1.05rem', color: selected ? accentColor : 'var(--text-main)', marginBottom: '2px' }}>{amountLine}</div>}
          <div style={{ fontSize: '0.77rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>{lang === 'en' ? subEn : subHi}</div>
        </div>
        <div style={{ width: '22px', height: '22px', borderRadius: '50%', flexShrink: 0, backgroundColor: selected ? accentColor : 'transparent', border: `2px solid ${selected ? accentColor : '#d1d5db'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }}>
          {selected && <CheckCircle2 size={13} color="white" />}
        </div>
      </div>
    </button>
  );
}

// ════════════════════════════════════════════════════════════════════════════
export default function Checkout() {
  const { lang, t } = useLang();
  const { getEstimatedTotal, nowCart, laterCart, clearCart, orderType } = useCart();
  const navigate = useNavigate();

  const activeCart = orderType === 'now' ? nowCart : laterCart;
  const subtotal   = getEstimatedTotal(orderType);

  // All countries with flag + dial code
  const allCountries = Country.getAllCountries();

  const [step, setStep] = useState(1);

  const [formData, setFormData] = useState({
    name: '', mobile: '', country: 'IN', stateCode: '', city: '', pincode: '', address: '',
    deliveryDate: getTomorrowStr(),
    paymentMethod: orderType === 'now' ? 'pay_now' : 'pay_later',
    gstNumber: '', applyGst: false,
  });

  const [errors,  setErrors]  = useState({});
  const [touched, setTouched] = useState({});
  const [submitAttempted, setSubmitAttempted] = useState(false);

  // Derived lists
  const stateOptions = State.getStatesOfCountry(formData.country).map(s => ({
    value: s.isoCode, label: s.name
  }));
  const cityOptions = formData.stateCode
    ? City.getCitiesOfState(formData.country, formData.stateCode).map(c => ({ value: c.name, label: c.name }))
    : [];

  const validators = makeValidators(formData.country);

  const gstAmount  = formData.applyGst && !validators.gstNumber(formData.gstNumber)
    ? Math.round(subtotal * GST_RATE) : 0;
  const total   = subtotal + gstAmount;
  const advance = Math.round(total * 0.2);
  const payableNow = formData.paymentMethod === 'advance' ? advance
    : formData.paymentMethod === 'pay_now' ? total : 0;

  const set = (field, val) => {
    setFormData(p => ({ ...p, [field]: val }));
    if (touched[field] && validators[field]) {
      setErrors(p => ({ ...p, [field]: validators[field](val) }));
    }
  };

  const blur = (field) => {
    setTouched(p => ({ ...p, [field]: true }));
    setErrors(p => ({ ...p, [field]: validators[field] ? validators[field](formData[field]) : '' }));
  };

  const validateStep = (fields) => {
    const newErrors = {}, newTouched = {};
    fields.forEach(f => {
      newTouched[f] = true;
      newErrors[f] = validators[f] ? validators[f](formData[f]) : '';
    });
    setTouched(p => ({ ...p, ...newTouched }));
    setErrors(p => ({ ...p, ...newErrors }));
    return fields.every(f => !newErrors[f]);
  };

  const goToStep = (n) => { setStep(n); window.scrollTo(0, 0); };

  const handleNext = (e) => {
    e.preventDefault();
    setSubmitAttempted(true);
    const step1Fields = ['name', 'mobile', 'country', 'stateCode', 'city', 'pincode', 'address'];
    if (formData.applyGst) step1Fields.push('gstNumber');
    if (validateStep(step1Fields)) goToStep(2);
  };

  const handlePlaceOrder = () => { clearCart(orderType); navigate('/order-confirmation'); };

  const paymentOptions = [
    ...(orderType === 'now' ? [{
      value: 'pay_now', icon: Zap, accentColor: '#f97316',
      labelEn: 'Pay Now (Full)', labelHi: 'अभी पूरा भुगतान',
      amountLine: `₹${total.toLocaleString('en-IN')}`,
      subEn: 'UPI / Bank — Priority dispatch', subHi: 'UPI / बैंक — प्राथमिकता डिलीवरी',
    }] : []),
    {
      value: 'advance', icon: Landmark, accentColor: '#7c3aed',
      labelEn: 'Advance 20%', labelHi: 'अग्रिम 20%',
      amountLine: `₹${advance.toLocaleString('en-IN')} now`,
      subEn: `Remaining ₹${(total - advance).toLocaleString('en-IN')} on delivery`,
      subHi: `शेष ₹${(total - advance).toLocaleString('en-IN')} डिलीवरी पर`,
    },
    ...(orderType === 'later' ? [{
      value: 'pay_later', icon: Banknote, accentColor: '#16a34a',
      labelEn: 'Pay on Delivery', labelHi: 'डिलीवरी पर भुगतान',
      amountLine: `₹${total.toLocaleString('en-IN')} on delivery`,
      subEn: 'Full payment when goods arrive', subHi: 'सामान मिलने पर पूरा भुगतान',
    }] : []),
  ];

  const selectedPayment = paymentOptions.find(p => p.value === formData.paymentMethod);
  const selectedCountry = allCountries.find(c => c.isoCode === formData.country);
  const selectedState   = stateOptions.find(s => s.value === formData.stateCode);

  // ── STEP 2: REVIEW ─────────────────────────────────────────────────────────
  if (step === 2) {
    return (
      <div className="animate-fade-in" style={{ maxWidth: '600px', margin: '0 auto', paddingBottom: '48px' }}>
        <style>{phoneCSS}</style>
        <StepBar step={3} lang={lang} onBack={() => goToStep(1)} />
        <h1 style={{ marginBottom: '6px' }}>{lang === 'en' ? 'Review & Confirm' : 'समीक्षा और पुष्टि'}</h1>
        <p style={{ marginBottom: '20px' }}>{lang === 'en' ? 'Check all details before placing your order.' : 'ऑर्डर देने से पहले सभी विवरण जाँचें।'}</p>

        {/* Order type badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 16px', borderRadius: 'var(--radius-md)', marginBottom: '16px', backgroundColor: orderType === 'now' ? '#fff7ed' : '#eff6ff', border: `1.5px solid ${orderType === 'now' ? '#fed7aa' : '#bfdbfe'}` }}>
          <span style={{ fontSize: '1.3rem' }}>{orderType === 'now' ? '⚡' : '🕐'}</span>
          <div>
            <div style={{ fontWeight: '700', color: orderType === 'now' ? '#c2410c' : '#1d4ed8' }}>
              {orderType === 'now' ? (lang === 'en' ? 'Order Now — Immediate Dispatch' : 'अभी ऑर्डर — तत्काल डिलीवरी') : (lang === 'en' ? 'Order for Later — Scheduled' : 'बाद के लिए ऑर्डर')}
            </div>
            {orderType === 'later' && <div style={{ fontSize: '0.8rem', color: '#1d4ed8' }}>{lang === 'en' ? 'Delivery Date:' : 'डिलीवरी:'} {formData.deliveryDate}</div>}
          </div>
        </div>

        {/* Delivery */}
        <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '20px', marginBottom: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '14px' }}>
            <h3 style={{ margin: 0 }}>{t('deliveryDetails')}</h3>
            <button onClick={() => goToStep(1)} style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--accent-color)' }}>✎ {lang === 'en' ? 'Edit' : 'बदलें'}</button>
          </div>
          {[
            [t('name'), formData.name],
            [t('mobile'), `+${selectedCountry?.phonecode || '91'} ${formData.mobile}`],
            ['Country', `${selectedCountry?.flag} ${selectedCountry?.name}`],
            ['State', selectedState?.label],
            ['City', formData.city],
            ['PIN / ZIP', formData.pincode],
            [t('address'), formData.address],
            ...(formData.applyGst && formData.gstNumber ? [['GSTIN', formData.gstNumber.toUpperCase()]] : []),
          ].filter(([, v]) => v).map(([k, v]) => (
            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', marginBottom: '8px', gap: '8px' }}>
              <span style={{ color: 'var(--text-muted)', flexShrink: 0, minWidth: '80px' }}>{k}</span>
              <span style={{ fontWeight: '600', textAlign: 'right' }}>{v}</span>
            </div>
          ))}
        </div>

        {/* Items */}
        <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '20px', marginBottom: '14px' }}>
          <h3 style={{ marginBottom: '12px' }}>{lang === 'en' ? 'Items' : 'आइटम'}</h3>
          {activeCart.map((item, idx) => {
            const name = item.type === 'custom' ? item.name : (lang === 'en' ? item.nameEn : item.nameHi);
            return (
              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', marginBottom: '8px', paddingBottom: '8px', borderBottom: idx < activeCart.length - 1 ? '1px dashed var(--border-color)' : 'none' }}>
                <span style={{ flex: 1, color: 'var(--text-muted)' }}>{name} × {item.qty}</span>
                <span style={{ fontWeight: '600' }}>{item.price ? `₹${(item.price * item.qty).toLocaleString('en-IN')}` : '--'}</span>
              </div>
            );
          })}
          <div style={{ borderTop: '2px solid var(--border-color)', paddingTop: '10px', marginTop: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', marginBottom: '6px' }}>
              <span>{lang === 'en' ? 'Subtotal' : 'उप-कुल'}</span><span style={{ fontWeight: '500' }}>₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            {gstAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', marginBottom: '6px', color: '#16a34a' }}>
                <span>GST 18% ({formData.gstNumber.toUpperCase()})</span><span style={{ fontWeight: '600' }}>+ ₹{gstAmount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '800', fontSize: '1.2rem', color: 'var(--primary-color)', paddingTop: '8px', borderTop: '1px dashed var(--border-color)' }}>
              <span>{lang === 'en' ? 'Grand Total' : 'कुल योग'}</span><span>₹{total.toLocaleString('en-IN')}</span>
            </div>
          </div>
        </div>

        {/* Payment */}
        <div style={{ backgroundColor: 'white', border: `1px solid var(--border-color)`, boxShadow: '0 8px 30px rgba(0,0,0,0.04)', borderRadius: 'var(--radius-md)', padding: '20px', marginBottom: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            {selectedPayment && (() => { const PIcon = selectedPayment.icon; return <div style={{background: 'var(--accent-gradient)', padding: '4px', borderRadius: '4px'}}><PIcon size={18} color="white" /></div>; })()}
            <h3 style={{ margin: 0, color: 'var(--primary-color)' }}>{lang === 'en' ? 'Payment' : 'भुगतान'}</h3>
            <button onClick={() => goToStep(1)} style={{ marginLeft: 'auto', fontSize: '0.8rem', fontWeight: '700', color: 'var(--accent-color)' }}>✎ {lang === 'en' ? 'Change' : 'बदलें'}</button>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.875rem', marginBottom: '4px' }}>
            <span style={{ color: 'var(--text-muted)' }}>{lang === 'en' ? 'Method' : 'विधि'}</span>
            <span style={{ fontWeight: '700', color: selectedPayment?.accentColor }}>{lang === 'en' ? selectedPayment?.labelEn : selectedPayment?.labelHi}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '900', fontSize: '1.2rem', marginTop: '10px', borderTop: `1px dashed var(--border-color)`, paddingTop: '10px', color: 'var(--primary-color)' }}>
            <span>{lang === 'en' ? 'Pay Now' : 'अभी भुगतान'}</span>
            <span>₹{payableNow.toLocaleString('en-IN')}</span>
          </div>
          {formData.paymentMethod === 'advance' && (
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
              {lang === 'en' ? `Remaining ₹${(total - advance).toLocaleString('en-IN')} on delivery` : `शेष ₹${(total - advance).toLocaleString('en-IN')} डिलीवरी पर`}
            </div>
          )}
        </div>

        {/* Navigation */}
        <div style={{ display: 'flex', gap: '12px' }}>
          <button onClick={() => goToStep(1)} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '13px 20px', border: '2px solid var(--border-color)', borderRadius: 'var(--radius-md)', fontWeight: '700', fontSize: '0.9rem', backgroundColor: 'white', color: 'var(--text-main)', cursor: 'pointer', flexShrink: 0 }}>
            <ChevronLeft size={18} /> {lang === 'en' ? 'Edit' : 'बदलें'}
          </button>
          <button onClick={handlePlaceOrder} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '13px 20px', backgroundColor: 'var(--accent-color)', color: 'white', borderRadius: 'var(--radius-md)', fontWeight: '800', fontSize: '1rem', cursor: 'pointer', boxShadow: '0 4px 12px rgba(249,115,22,0.35)', transition: 'background 0.15s' }}
            onMouseOver={e => e.currentTarget.style.background = 'var(--accent-hover)'}
            onMouseOut={e => e.currentTarget.style.background = 'var(--accent-color)'}>
            <CheckCircle2 size={18} /> {t('placeOrder')} <ChevronRight size={18} />
          </button>
        </div>
      </div>
    );
  }

  // ── STEP 1: DETAILS ────────────────────────────────────────────────────────
  return (
    <div className="animate-fade-in" style={{ maxWidth: '600px', margin: '0 auto', paddingBottom: '48px' }}>
      <StepBar step={1} lang={lang} onBack={() => navigate(-1)} />
      <h1 style={{ marginBottom: '6px' }}>{t('checkout')}</h1>
      <p style={{ marginBottom: '4px' }}>
        {activeCart.length} {lang === 'en' ? 'item(s)' : 'आइटम'} • {lang === 'en' ? 'Subtotal' : 'उप-कुल'}: <strong>₹{subtotal.toLocaleString('en-IN')}</strong>
      </p>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: orderType === 'now' ? '#fff7ed' : '#eff6ff', border: `1.5px solid ${orderType === 'now' ? '#fed7aa' : '#bfdbfe'}`, padding: '5px 14px', borderRadius: '999px', fontSize: '0.82rem', fontWeight: '700', marginBottom: '24px', color: orderType === 'now' ? '#c2410c' : '#1d4ed8' }}>
        {orderType === 'now' ? '⚡' : '🕐'} {orderType === 'now' ? (lang === 'en' ? 'Order Now — Immediate' : 'अभी ऑर्डर') : (lang === 'en' ? 'Order for Later — Scheduled' : 'बाद के लिए')}
      </div>

      <form onSubmit={handleNext} noValidate>

        {/* ── GST ─────────────────────────────────────────────── */}
        <SectionTitle>🧾 GST {lang === 'en' ? 'Details (Optional)' : 'विवरण (वैकल्पिक)'}</SectionTitle>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'white', border: '1px solid var(--border-color)', padding: '14px 16px', borderRadius: 'var(--radius-md)', marginBottom: '12px' }}>
          <div>
            <span style={{ fontWeight: '600', display: 'block', fontSize: '0.95rem' }}>{lang === 'en' ? 'I have a GST Number' : 'मेरे पास GST नंबर है'}</span>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{lang === 'en' ? '18% GST will be added to subtotal' : 'उप-कुल पर 18% GST जुड़ेगा'}</span>
          </div>
          <div onClick={() => setFormData(p => ({ ...p, applyGst: !p.applyGst }))} style={{ width: '44px', height: '24px', borderRadius: '999px', backgroundColor: formData.applyGst ? 'var(--accent-color)' : '#d1d5db', position: 'relative', cursor: 'pointer', transition: 'background-color 0.2s', flexShrink: 0 }}>
            <div style={{ position: 'absolute', top: '3px', left: formData.applyGst ? '23px' : '3px', width: '18px', height: '18px', borderRadius: '50%', backgroundColor: 'white', boxShadow: '0 1px 3px rgba(0,0,0,0.2)', transition: 'left 0.2s' }} />
          </div>
        </div>
        {formData.applyGst && (
          <>
            <Field
              label="GST Number" required note="(15 characters — e.g. 27AAPFU0939F1ZV)"
              value={formData.gstNumber} maxLength={15}
              onChange={e => set('gstNumber', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15))}
              onBlur={() => blur('gstNumber')}
              error={errors.gstNumber} touched={touched.gstNumber}
              placeholder="27AAPFU0939F1ZV"
            />
            {formData.gstNumber && !errors.gstNumber && (
              <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', padding: '12px 14px', borderRadius: 'var(--radius-sm)', marginBottom: '16px', fontSize: '0.875rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}><span>Subtotal</span><span style={{ fontWeight: '500' }}>₹{subtotal.toLocaleString('en-IN')}</span></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', color: '#15803d' }}><span>+ GST @ 18%</span><span style={{ fontWeight: '600' }}>₹{Math.round(subtotal * GST_RATE).toLocaleString('en-IN')}</span></div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '700', borderTop: '1px solid #bbf7d0', paddingTop: '8px', marginTop: '6px' }}><span>{lang === 'en' ? 'Total with GST' : 'GST सहित कुल'}</span><span>₹{(subtotal + Math.round(subtotal * GST_RATE)).toLocaleString('en-IN')}</span></div>
              </div>
            )}
          </>
        )}

        {/* ── DELIVERY DATE ────────────────────────────────────── */}
        {orderType === 'later' && (
          <>
            <SectionTitle>📅 {lang === 'en' ? 'Delivery Schedule' : 'डिलीवरी शेड्यूल'}</SectionTitle>
            <Field type="date" label={lang === 'en' ? 'Requested Delivery Date' : 'अनुरोधित डिलीवरी तारीख'} required
              value={formData.deliveryDate}
              onChange={e => set('deliveryDate', e.target.value)}
              onBlur={() => {}}
              error="" touched={false}
              extraStyle={{ max: undefined }}
            />
            <p style={{ fontSize: '0.78rem', marginTop: '-12px', marginBottom: '12px', color: 'var(--text-muted)' }}>
              ⚠ {lang === 'en' ? 'Earliest available delivery date is tomorrow.' : 'उपलब्ध सबसे जल्दी डिलीवरी कल है।'}
            </p>
          </>
        )}

        {/* ── PAYMENT ──────────────────────────────────────────── */}
        <SectionTitle>💳 {lang === 'en' ? 'Select Payment Option' : 'भुगतान विकल्प चुनें'}</SectionTitle>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '8px' }}>
          {paymentOptions.map(opt => (
            <PaymentCard key={opt.value} lang={lang} {...opt}
              selected={formData.paymentMethod === opt.value}
              onSelect={v => setFormData(p => ({ ...p, paymentMethod: v }))}
            />
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 12px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 'var(--radius-sm)', marginBottom: '4px', fontSize: '0.8rem' }}>
          <CheckCircle2 size={14} color="#16a34a" />
          <span style={{ color: '#15803d', fontWeight: '600' }}>
            {lang === 'en' ? `Selected: ${selectedPayment?.labelEn}` : `चुना गया: ${selectedPayment?.labelHi}`}
            {' — '}{lang === 'en' ? 'Pay Now:' : 'अभी:'} ₹{payableNow.toLocaleString('en-IN')}
          </span>
        </div>

        {/* ── DELIVERY DETAILS ─────────────────────────────────── */}
        <SectionTitle>📍 {t('deliveryDetails')}</SectionTitle>

        <Field label={t('name')} required value={formData.name}
          onChange={e => set('name', e.target.value)} onBlur={() => blur('name')}
          error={errors.name} touched={touched.name} placeholder={lang === 'en' ? 'Full name' : 'पूरा नाम'} />

        {/* Country */}
        <StyledSelect label={lang === 'en' ? 'Country' : 'देश'} required
          value={formData.country}
          onChange={e => { set('country', e.target.value); setFormData(p => ({ ...p, country: e.target.value, stateCode: '', city: '' })); }}
          onBlur={() => blur('country')}
          placeholder={lang === 'en' ? 'Select Country' : 'देश चुनें'}
          options={allCountries.map(c => ({ value: c.isoCode, label: `${c.flag} ${c.name}` }))}
          error={errors.country} touched={touched.country}
        />

        {/* Custom Mobile Input based on Country */}
        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', marginBottom: '6px', fontWeight: '600', fontSize: '0.875rem' }}>
            {t('mobile')} <span style={{ color: '#dc2626' }}>*</span>
            <span style={{ fontSize: '0.72rem', fontWeight: '400', color: 'var(--text-muted)', marginLeft: '6px' }}>
              {lang === 'en' ? '(auto-validates by country)' : '(देश अनुसार स्वतः जाँच)'}
            </span>
          </label>
          <div style={{ display: 'flex', border: `1.5px solid ${touched.mobile && errors.mobile ? '#dc2626' : touched.mobile && formData.mobile && !errors.mobile ? '#16a34a' : 'var(--border-color)'}`, borderRadius: 'var(--radius-md)', overflow: 'hidden', boxShadow: touched.mobile && errors.mobile ? '0 0 0 2px #fecaca' : touched.mobile && formData.mobile && !errors.mobile ? '0 0 0 2px #bbf7d0' : 'none' }}>
            <div style={{ padding: '11px 14px', backgroundColor: '#f9fafb', borderRight: '1.5px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-main)', fontSize: '0.9rem', fontWeight: '500' }}>
              <span>{selectedCountry?.flag || '🇮🇳'}</span>
              <span>+{selectedCountry?.phonecode || '91'}</span>
            </div>
            <input
              type="tel"
              value={formData.mobile}
              onChange={e => set('mobile', e.target.value.replace(/\\D/g, '').slice(0, 15))}
              onBlur={() => blur('mobile')}
              placeholder={lang === 'en' ? 'Phone number' : 'फ़ोन नंबर'}
              style={{ flex: 1, padding: '11px 14px', border: 'none', outline: 'none', fontSize: '0.9rem', fontFamily: 'inherit' }}
            />
          </div>
          {touched.mobile && errors.mobile && <FieldError msg={errors.mobile} />}
          {touched.mobile && !errors.mobile && formData.mobile && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#16a34a', fontSize: '0.78rem', marginTop: '4px' }}>
              <CheckCircle2 size={13} /> {lang === 'en' ? 'Valid number' : 'सही नंबर'}
            </div>
          )}
        </div>

        {/* State */}
        <StyledSelect label={lang === 'en' ? 'State / Province' : 'राज्य'} required
          value={formData.stateCode}
          onChange={e => { set('stateCode', e.target.value); setFormData(p => ({ ...p, stateCode: e.target.value, city: '' })); }}
          onBlur={() => blur('stateCode')}
          placeholder={lang === 'en' ? 'Select State' : 'राज्य चुनें'}
          options={stateOptions}
          error={errors.stateCode} touched={touched.stateCode}
        />

        {/* City */}
        {cityOptions.length > 0 ? (
          <StyledSelect label={lang === 'en' ? 'City / Town / Village' : 'शहर / कस्बा / गाँव'} required
            value={formData.city}
            onChange={e => set('city', e.target.value)}
            onBlur={() => blur('city')}
            placeholder={lang === 'en' ? 'Select City' : 'शहर चुनें'}
            options={cityOptions}
            error={errors.city} touched={touched.city}
          />
        ) : (
          <Field label={lang === 'en' ? 'City / Town / Village' : 'शहर / कस्बा / गाँव'} required
            value={formData.city}
            onChange={e => set('city', e.target.value)} onBlur={() => blur('city')}
            error={errors.city} touched={touched.city}
            placeholder={lang === 'en' ? 'Enter city, town or village' : 'शहर, कस्बा या गाँव'}
          />
        )}

        {/* Pincode */}
        <Field label={lang === 'en' ? 'PIN / ZIP Code' : 'पिन / ZIP कोड'} required
          type="tel" maxLength={10}
          value={formData.pincode}
          onChange={e => set('pincode', e.target.value.replace(/\D/g, '').slice(0, 10))}
          onBlur={() => blur('pincode')}
          error={errors.pincode} touched={touched.pincode}
          placeholder={lang === 'en' ? 'e.g. 110001' : 'जैसे 110001'}
          note={lang === 'en' ? '(4–10 digits)' : '(4–10 अंक)'}
        />

        {/* Full address */}
        <Field label={t('address')} required type="textarea"
          value={formData.address}
          onChange={e => set('address', e.target.value)} onBlur={() => blur('address')}
          error={errors.address} touched={touched.address}
          placeholder={lang === 'en' ? 'House no., street, landmark...' : 'मकान नं., गली, लैंडमार्क...'}
        />

        {/* Error summary */}
        {submitAttempted && Object.values(errors).some(Boolean) && (
          <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: 'var(--radius-sm)', padding: '12px 16px', marginBottom: '16px', display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
            <AlertCircle size={18} color="#dc2626" style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: '700', color: '#dc2626', marginBottom: '4px' }}>
                {lang === 'en' ? 'Please fix the errors above to continue.' : 'जारी रखने के लिए ऊपर की गलतियाँ ठीक करें।'}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#991b1b' }}>
                {Object.values(errors).filter(Boolean).length} {lang === 'en' ? 'field(s) need attention' : 'फ़ील्ड में सुधार ज़रूरी है'}
              </div>
            </div>
          </div>
        )}

        {/* Nav buttons */}
        <div style={{ display: 'flex', gap: '12px', marginTop: '28px' }}>
          <button type="button" onClick={() => navigate(-1)} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '13px 20px', border: '2px solid var(--border-color)', borderRadius: 'var(--radius-full)', fontWeight: '700', fontSize: '0.9rem', backgroundColor: 'white', color: 'var(--text-main)', cursor: 'pointer', flexShrink: 0 }}>
            <ChevronLeft size={18} /> {lang === 'en' ? 'Back' : 'वापस'}
          </button>
          <button type="submit" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '13px 20px', background: 'var(--accent-gradient)', color: 'white', borderRadius: 'var(--radius-full)', fontWeight: '800', fontSize: '1rem', cursor: 'pointer', boxShadow: '0 4px 14px rgba(139, 92, 246, 0.3)', transition: 'transform 0.2s, box-shadow 0.2s' }}
            onMouseOver={e => { e.currentTarget.style.transform = 'scale(1.02)'; e.currentTarget.style.boxShadow = '0 6px 20px rgba(236, 72, 153, 0.4)'; }}
            onMouseOut={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 4px 14px rgba(139, 92, 246, 0.3)'; }}>
            {lang === 'en' ? 'Save & Review Order' : 'सेव करें और देखें'} <ChevronRight size={18} />
          </button>
        </div>
      </form>
    </div>
  );
}
