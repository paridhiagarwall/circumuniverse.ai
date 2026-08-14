import { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import { Button } from '../components/ui/Button';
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
    <div className="mb-7">
      {/* Back arrow row */}
      <div className="flex items-center gap-2 mb-5">
        {step > 1 && (
          <button onClick={onBack} className="flex items-center gap-1 text-muted-foreground font-semibold text-sm py-1 hover:text-foreground transition-colors">
            <ArrowLeft className="h-4 w-4" /> {lang === 'en' ? 'Back' : 'वापस'}
          </button>
        )}
      </div>
      {/* Step dots */}
      <div className="flex items-center">
        {steps.map((s, i) => {
          const idx = i + 1;
          const done = step > idx;
          const active = step === idx;
          return (
            <div key={i} className={`flex items-center ${i < steps.length - 1 ? 'flex-1' : 'flex-none'}`}>
              <div className="flex flex-col items-center gap-1.5">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-extrabold text-sm transition-all shrink-0 ${
                  done ? 'bg-green-600 text-white' : active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                }`}>
                  {done ? <CheckCircle2 className="h-4 w-4" /> : idx}
                </div>
                <span className={`text-[10px] font-semibold whitespace-nowrap ${
                  active ? 'text-primary' : done ? 'text-green-600' : 'text-muted-foreground'
                }`}>
                  {s}
                </span>
              </div>
              {i < steps.length - 1 && (
                <div className={`flex-1 h-0.5 mx-1.5 mb-4 transition-colors ${done ? 'bg-green-600' : 'bg-muted'}`} />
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
    <h2 className="text-sm font-bold mb-3.5 mt-7 pb-2 border-b-2 border-muted text-primary flex items-center gap-1.5">
      {children}
    </h2>
  );
}

// ── Field Error ──────────────────────────────────────────────────────────────
function FieldError({ msg }) {
  if (!msg) return null;
  return (
    <div className="flex items-center gap-1.5 text-destructive text-xs mt-1 mb-2">
      <AlertCircle className="h-3.5 w-3.5" /> {msg}
    </div>
  );
}

// ── Styled Select ─────────────────────────────────────────────────────────────
function StyledSelect({ label, value, onChange, onBlur, options, placeholder, error, touched, required }) {
  const isValid = touched && value && !error;
  const isError = touched && error;
  return (
    <div className="mb-4">
      <label className="block mb-1.5 font-semibold text-sm text-foreground">
        {label} {required && <span className="text-destructive">*</span>}
      </label>
      <select
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        className={`w-full px-3.5 py-2.5 rounded-sm text-sm font-medium border bg-background outline-none cursor-pointer ${
          isError ? 'border-destructive' : isValid ? 'border-green-600' : 'border-input focus:border-ring focus:ring-1 focus:ring-ring'
        }`}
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
function Field({ label, value, onChange, onBlur, placeholder, error, touched, required, type = 'text', maxLength, note, extraClassName }) {
  const isValid = touched && value && !error;
  const isError = touched && error;
  return (
    <div className="mb-4">
      <label className="block mb-1.5 font-semibold text-sm text-foreground">
        {label} {required && <span className="text-destructive">*</span>}
        {note && <span className="text-[11px] font-normal text-muted-foreground ml-1.5">{note}</span>}
      </label>
      {type === 'textarea' ? (
        <textarea
          value={value} onChange={onChange} onBlur={onBlur} placeholder={placeholder} maxLength={maxLength} rows={3}
          className={`w-full px-3.5 py-2.5 rounded-sm text-sm font-medium border bg-background outline-none resize-y ${
            isError ? 'border-destructive' : isValid ? 'border-green-600' : 'border-input focus:border-ring focus:ring-1 focus:ring-ring'
          } ${extraClassName || ''}`}
        />
      ) : (
        <input
          type={type} value={value} onChange={onChange} onBlur={onBlur} placeholder={placeholder} maxLength={maxLength}
          className={`w-full px-3.5 py-2.5 rounded-sm text-sm font-medium border bg-background outline-none ${
            isError ? 'border-destructive' : isValid ? 'border-green-600' : 'border-input focus:border-ring focus:ring-1 focus:ring-ring'
          } ${extraClassName || ''}`}
        />
      )}
      <div className="flex justify-between">
        <FieldError msg={isError ? error : ''} />
        {maxLength && <span className={`text-[11px] font-semibold ml-auto mt-1 ${value?.length === maxLength ? 'text-green-600' : 'text-muted-foreground'}`}>{value?.length || 0}/{maxLength}</span>}
      </div>
    </div>
  );
}

// ── Payment Card ─────────────────────────────────────────────────────────────
function PaymentCard({ value, selected, onSelect, icon: Icon, labelEn, labelHi, amountLine, subEn, subHi, accentColor, lang }) {
  return (
    <button type="button" onClick={() => onSelect(value)} className={`
      w-full text-left cursor-pointer p-4.5 rounded-sm transition-all relative overflow-hidden border
      ${selected ? 'bg-muted border-foreground' : 'bg-card border-border hover:border-foreground/50'}
    `}>
      {selected && <div className="absolute top-0 left-0 right-0 h-1 bg-foreground" />}
      <div className="flex items-start gap-3 mt-1">
        <div className={`w-10 h-10 rounded-sm flex items-center justify-center shrink-0 transition-colors ${selected ? 'bg-foreground' : 'bg-muted'}`}>
          <Icon className={`h-5 w-5 ${selected ? 'text-background' : 'text-foreground'}`} />
        </div>
        <div className="flex-1">
          <div className={`font-bold text-sm mb-0.5 ${selected ? 'text-foreground' : 'text-foreground'}`}>
            {lang === 'en' ? labelEn : labelHi}
          </div>
          {amountLine && <div className={`font-extrabold text-base mb-0.5 ${selected ? 'text-foreground' : 'text-foreground'}`}>{amountLine}</div>}
          <div className="text-xs text-muted-foreground leading-snug">{lang === 'en' ? subEn : subHi}</div>
        </div>
        <div className={`w-5 h-5 rounded-full shrink-0 border flex items-center justify-center transition-all ${selected ? 'bg-foreground border-foreground' : 'bg-transparent border-border'}`}>
          {selected && <CheckCircle2 className="h-3 w-3 text-background" />}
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

  const [isProcessing, setIsProcessing] = useState(false);

  const handlePlaceOrder = () => {
    if (formData.paymentMethod === 'pay_now' || formData.paymentMethod === 'advance') {
      setIsProcessing(true);
      setTimeout(() => {
        setIsProcessing(false);
        clearCart(orderType);
        navigate('/order-confirmation');
      }, 2000);
    } else {
      clearCart(orderType);
      navigate('/order-confirmation');
    }
  };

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
      <div className="animate-in fade-in duration-500 max-w-xl mx-auto pb-12">
        <StepBar step={3} lang={lang} onBack={() => goToStep(1)} />
        <h1 className="text-2xl font-black mb-1.5 tracking-tight">{lang === 'en' ? 'Review & Confirm' : 'समीक्षा और पुष्टि'}</h1>
        <p className="text-muted-foreground mb-5">{lang === 'en' ? 'Check all details before placing your order.' : 'ऑर्डर देने से पहले सभी विवरण जाँचें।'}</p>

        {/* Order type badge */}
        <div className={`flex items-center gap-2.5 p-3 rounded-md mb-4 border-2 ${orderType === 'now' ? 'bg-orange-50 border-orange-200' : 'bg-blue-50 border-blue-200'}`}>
          <span className="text-xl">{orderType === 'now' ? '⚡' : '🕐'}</span>
          <div>
            <div className={`font-bold ${orderType === 'now' ? 'text-orange-700' : 'text-blue-700'}`}>
              {orderType === 'now' ? (lang === 'en' ? 'Order Now — Immediate Dispatch' : 'अभी ऑर्डर — तत्काल डिलीवरी') : (lang === 'en' ? 'Order for Later — Scheduled' : 'बाद के लिए ऑर्डर')}
            </div>
            {orderType === 'later' && <div className="text-xs text-blue-700 font-medium mt-0.5">{lang === 'en' ? 'Delivery Date:' : 'डिलीवरी:'} {formData.deliveryDate}</div>}
          </div>
        </div>

        {/* Delivery */}
        <div className="bg-card border border-border rounded-sm p-5 mb-3.5">
          <div className="flex justify-between mb-3.5">
            <h3 className="m-0 font-extrabold">{t('deliveryDetails')}</h3>
            <Button variant="link" onClick={() => goToStep(1)} className="text-xs font-bold text-primary p-0 h-auto">✎ {lang === 'en' ? 'Edit' : 'बदलें'}</Button>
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
            <div key={k} className="flex justify-between text-sm mb-2 gap-2">
              <span className="text-muted-foreground shrink-0 min-w-[80px]">{k}</span>
              <span className="font-semibold text-right">{v}</span>
            </div>
          ))}
        </div>

        {/* Items */}
        <div className="bg-card border border-border rounded-sm p-5 mb-3.5">
          <h3 className="mb-3 font-extrabold">{lang === 'en' ? 'Items' : 'आइटम'}</h3>
          {activeCart.map((item, idx) => {
            const name = item.type === 'custom' ? item.name : (lang === 'en' ? item.nameEn : item.nameHi);
            return (
              <div key={idx} className={`flex justify-between text-sm mb-2 pb-2 ${idx < activeCart.length - 1 ? 'border-b border-dashed border-border' : ''}`}>
                <span className="flex-1 text-muted-foreground pr-2">{name} × {item.qty}</span>
                <span className="font-semibold">{item.price ? `₹${(item.price * item.qty).toLocaleString('en-IN')}` : '--'}</span>
              </div>
            );
          })}
          <div className="border-t-2 border-border pt-2.5 mt-2">
            <div className="flex justify-between text-sm mb-1.5">
              <span>{lang === 'en' ? 'Subtotal' : 'उप-कुल'}</span><span className="font-medium">₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            {gstAmount > 0 && (
              <div className="flex justify-between text-sm mb-1.5 text-green-600">
                <span>GST 18% ({formData.gstNumber.toUpperCase()})</span><span className="font-semibold">+ ₹{gstAmount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between font-black text-lg text-primary pt-2 border-t border-dashed border-border mt-1">
              <span>{lang === 'en' ? 'Grand Total' : 'कुल योग'}</span><span>₹{total.toLocaleString('en-IN')}</span>
            </div>
          </div>
        </div>

        {/* Payment */}
        <div className="bg-card border border-border rounded-sm p-5 mb-7">
          <div className="flex items-center gap-2.5 mb-2.5">
            {selectedPayment && (() => { const PIcon = selectedPayment.icon; return <div className="bg-foreground p-1 rounded-sm"><PIcon className="h-4 w-4 text-background" /></div>; })()}
            <h3 className="m-0 text-primary font-extrabold">{lang === 'en' ? 'Payment' : 'भुगतान'}</h3>
            <Button variant="link" onClick={() => goToStep(1)} className="ml-auto text-xs font-bold text-primary p-0 h-auto">✎ {lang === 'en' ? 'Change' : 'बदलें'}</Button>
          </div>
          <div className="flex justify-between text-sm mb-1">
            <span className="text-muted-foreground">{lang === 'en' ? 'Method' : 'विधि'}</span>
            <span className="font-bold text-foreground">{lang === 'en' ? selectedPayment?.labelEn : selectedPayment?.labelHi}</span>
          </div>
          <div className="flex justify-between font-black text-lg mt-2.5 border-t border-dashed border-border pt-2.5 text-primary">
            <span>{lang === 'en' ? 'Pay Now' : 'अभी भुगतान'}</span>
            <span>₹{payableNow.toLocaleString('en-IN')}</span>
          </div>
          {formData.paymentMethod === 'advance' && (
            <div className="text-xs text-muted-foreground mt-1.5 font-medium">
              {lang === 'en' ? `Remaining ₹${(total - advance).toLocaleString('en-IN')} on delivery` : `शेष ₹${(total - advance).toLocaleString('en-IN')} डिलीवरी पर`}
            </div>
          )}
        </div>

        {/* Navigation */}
        <div className="flex gap-3">
          <Button variant="outline" size="lg" onClick={() => goToStep(1)} className="font-bold shrink-0">
            <ChevronLeft className="mr-1 h-5 w-5" /> {lang === 'en' ? 'Edit' : 'बदलें'}
          </Button>
          <Button size="lg" onClick={handlePlaceOrder} disabled={isProcessing} className="flex-1 font-extrabold">
            {isProcessing ? <span className="animate-pulse">{lang === 'en' ? 'Processing...' : 'प्रोसेस हो रहा है...'}</span> : <><CheckCircle2 className="mr-2 h-5 w-5" /> {t('placeOrder')} <ChevronRight className="ml-1 h-5 w-5" /></>}
          </Button>
        </div>
      </div>
    );
  }

  // ── STEP 1: DETAILS ────────────────────────────────────────────────────────
  return (
    <div className="animate-in fade-in duration-500 max-w-xl mx-auto pb-12">
      <StepBar step={1} lang={lang} onBack={() => navigate(-1)} />
      <h1 className="text-2xl font-black mb-1.5 tracking-tight">{t('checkout')}</h1>
      <p className="mb-1 text-muted-foreground text-sm">
        {activeCart.length} {lang === 'en' ? 'item(s)' : 'आइटम'} • {lang === 'en' ? 'Subtotal' : 'उप-कुल'}: <strong className="text-foreground">₹{subtotal.toLocaleString('en-IN')}</strong>
      </p>
      <div className={`inline-flex items-center gap-1.5 border-2 px-3.5 py-1 rounded-full text-[13px] font-bold mb-6 ${orderType === 'now' ? 'bg-orange-50 border-orange-200 text-orange-700' : 'bg-blue-50 border-blue-200 text-blue-700'}`}>
        {orderType === 'now' ? '⚡' : '🕐'} {orderType === 'now' ? (lang === 'en' ? 'Order Now — Immediate' : 'अभी ऑर्डर') : (lang === 'en' ? 'Order for Later — Scheduled' : 'बाद के लिए')}
      </div>

      <form onSubmit={handleNext} noValidate>

        {/* ── GST ─────────────────────────────────────────────── */}
        <SectionTitle>🧾 GST {lang === 'en' ? 'Details (Optional)' : 'विवरण (वैकल्पिक)'}</SectionTitle>
        <div className="flex items-center justify-between bg-card border border-border p-3.5 rounded-sm mb-3">
          <div>
            <span className="font-bold block text-sm">{lang === 'en' ? 'I have a GST Number' : 'मेरे पास GST नंबर है'}</span>
            <span className="text-xs text-muted-foreground font-medium">{lang === 'en' ? '18% GST will be added to subtotal' : 'उप-कुल पर 18% GST जुड़ेगा'}</span>
          </div>
          <div onClick={() => setFormData(p => ({ ...p, applyGst: !p.applyGst }))} className={`w-11 h-6 rounded-full relative cursor-pointer transition-colors shrink-0 ${formData.applyGst ? 'bg-foreground' : 'bg-muted-foreground/30'}`}>
            <div className={`absolute top-[3px] w-[18px] h-[18px] rounded-full bg-background shadow-sm transition-all ${formData.applyGst ? 'left-[23px]' : 'left-[3px]'}`} />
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
              <div className="bg-green-50 border border-green-200 p-3.5 rounded-sm mb-4 text-sm">
                <div className="flex justify-between mb-1"><span>Subtotal</span><span className="font-medium">₹{subtotal.toLocaleString('en-IN')}</span></div>
                <div className="flex justify-between mb-1 text-green-700"><span>+ GST @ 18%</span><span className="font-bold">₹{Math.round(subtotal * GST_RATE).toLocaleString('en-IN')}</span></div>
                <div className="flex justify-between font-extrabold border-t border-green-200 pt-2 mt-1.5 text-foreground"><span>{lang === 'en' ? 'Total with GST' : 'GST सहित कुल'}</span><span>₹{(subtotal + Math.round(subtotal * GST_RATE)).toLocaleString('en-IN')}</span></div>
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
              extraClassName="cursor-pointer"
            />
            <p className="text-xs -mt-3 mb-3 text-muted-foreground font-medium">
              ⚠ {lang === 'en' ? 'Earliest available delivery date is tomorrow.' : 'उपलब्ध सबसे जल्दी डिलीवरी कल है।'}
            </p>
          </>
        )}

        {/* ── PAYMENT ──────────────────────────────────────────── */}
        <SectionTitle>💳 {lang === 'en' ? 'Select Payment Option' : 'भुगतान विकल्प चुनें'}</SectionTitle>
        <div className="flex flex-col gap-3 mb-2">
          {paymentOptions.map(opt => (
            <PaymentCard key={opt.value} lang={lang} {...opt}
              selected={formData.paymentMethod === opt.value}
              onSelect={v => setFormData(p => ({ ...p, paymentMethod: v }))}
            />
          ))}
        </div>
        <div className="flex items-center gap-1.5 px-3 py-2 bg-green-50 border border-green-200 rounded-sm mb-1 text-xs">
          <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
          <span className="text-green-700 font-bold">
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
        <div className="mb-4">
          <label className="block mb-1.5 font-semibold text-sm text-foreground">
            {t('mobile')} <span className="text-destructive">*</span>
            <span className="text-[11px] font-normal text-muted-foreground ml-1.5">
              {lang === 'en' ? '(auto-validates by country)' : '(देश अनुसार स्वतः जाँच)'}
            </span>
          </label>
          <div className={`flex border rounded-sm overflow-hidden bg-card focus-within:ring-1 focus-within:ring-ring focus-within:border-ring transition-all ${
            touched.mobile && errors.mobile ? 'border-destructive' : touched.mobile && formData.mobile && !errors.mobile ? 'border-green-600' : 'border-input'
          }`}>
            <div className="px-3.5 py-2.5 bg-muted border-r border-border flex items-center gap-1.5 text-foreground text-sm font-semibold">
              <span>{selectedCountry?.flag || '🇮🇳'}</span>
              <span>+{selectedCountry?.phonecode || '91'}</span>
            </div>
            <input
              type="tel"
              value={formData.mobile}
              onChange={e => set('mobile', e.target.value.replace(/\D/g, '').slice(0, 15))}
              onBlur={() => blur('mobile')}
              placeholder={lang === 'en' ? 'Phone number' : 'फ़ोन नंबर'}
              className="flex-1 px-3.5 py-2.5 border-none outline-none text-sm font-medium bg-transparent text-foreground placeholder:text-muted-foreground"
            />
          </div>
          {touched.mobile && errors.mobile && <FieldError msg={errors.mobile} />}
          {touched.mobile && !errors.mobile && formData.mobile && (
            <div className="flex items-center gap-1 text-green-600 text-xs mt-1 mb-2 font-semibold">
              <CheckCircle2 className="h-3.5 w-3.5" /> {lang === 'en' ? 'Valid number' : 'सही नंबर'}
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
          <div className="bg-red-50 border border-red-200 rounded-sm p-3.5 mb-4 flex gap-2.5 items-start">
            <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-destructive mb-1 text-sm">
                {lang === 'en' ? 'Please fix the errors above to continue.' : 'जारी रखने के लिए ऊपर की गलतियाँ ठीक करें।'}
              </div>
              <div className="text-xs text-red-900 font-medium">
                {Object.values(errors).filter(Boolean).length} {lang === 'en' ? 'field(s) need attention' : 'फ़ील्ड में सुधार ज़रूरी है'}
              </div>
            </div>
          </div>
        )}

        {/* Nav buttons */}
        <div className="flex gap-3 mt-7">
          <Button type="button" variant="outline" size="lg" onClick={() => navigate(-1)} className="font-bold shrink-0">
            <ChevronLeft className="mr-1 h-5 w-5" /> {lang === 'en' ? 'Back' : 'वापस'}
          </Button>
          <Button type="submit" size="lg" className="flex-1 font-extrabold">
            {lang === 'en' ? 'Save & Review Order' : 'सेव करें और देखें'} <ChevronRight className="ml-1 h-5 w-5" />
          </Button>
        </div>
      </form>
    </div>
  );
}
