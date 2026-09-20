import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';
import { openRazorpayCheckout } from '../lib/razorpay';
import { Button } from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Country, State, City } from 'country-state-city';
import { normalizeNationalNumber, isValidMobileNumber, mobilePlaceholder, mobileErrorMessage } from '../lib/phoneValidation';
import { GST_RATE } from '../data/demo';
import { getISTTomorrowDateString, formatDateDMY } from '../lib/dateFormat';
import {
  CheckCircle2, AlertCircle, Zap, Clock, HelpCircle,
  ChevronLeft, ChevronRight, ArrowLeft
} from 'lucide-react';

// "Tomorrow" in IST, not the browser's local zone — this app only delivers
// within India, so the earliest dispatch floor must follow the IST calendar
// day regardless of where the customer's device thinks "today" is.
function getTomorrowStr() {
  return getISTTomorrowDateString();
}

// ── Validators ──────────────────────────────────────────────────────────────
function makeValidators(countryIso) {
  const c = Country.getCountryByCode(countryIso) || { phonecode: '91', name: 'India' };
  return {
    name:      v => v.trim().length < 2 ? 'Min 2 characters required' : '',
    mobile:    v => {
      if (!v) return 'Phone number is required';
      if (!isValidMobileNumber(v, countryIso)) return mobileErrorMessage(countryIso, c.name);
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
    ? ['Delivery & Payment', 'Review & Confirm']
    : ['डिलीवरी और पेमेंट', 'रिव्यू और कन्फर्म'];
  return (
    <div className="mb-8">
      {/* Back arrow row */}
      <div className="flex items-center gap-2 mb-6">
        {step > 1 && (
          <button onClick={onBack} className="flex items-center gap-1 text-slate-500 font-bold text-sm py-1 hover:text-[#0B5ED7] transition-colors">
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
              <div className="flex flex-col items-center gap-2">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm transition-all shrink-0 ${
                  done ? 'bg-[#16A34A] text-white shadow-md' : active ? 'bg-[#0B5ED7] text-white shadow-md' : 'bg-slate-100 text-slate-400 border border-slate-200'
                }`}>
                  {done ? <CheckCircle2 className="h-5 w-5" /> : idx}
                </div>
                <span className={`text-[11px] font-bold whitespace-nowrap ${
                  active ? 'text-[#0B5ED7]' : done ? 'text-[#16A34A]' : 'text-slate-400'
                }`}>
                  {s}
                </span>
              </div>
              {i < steps.length - 1 && (
                <div className={`flex-1 h-1 mx-2 mb-5 transition-colors rounded-full ${done ? 'bg-[#16A34A]' : 'bg-slate-100'}`} />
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
    <h2 className="text-sm font-bold mb-4 mt-8 pb-3 border-b border-slate-200 text-slate-900 flex items-center gap-2">
      {children}
    </h2>
  );
}

// ── Field Error ──────────────────────────────────────────────────────────────
function FieldError({ msg }) {
  if (!msg) return null;
  return (
    <div className="flex items-center gap-1.5 text-red-600 text-xs mt-1.5 mb-2 font-medium">
      <AlertCircle className="h-3.5 w-3.5" /> {msg}
    </div>
  );
}

// ── Styled Select ─────────────────────────────────────────────────────────────
function StyledSelect({ label, value, onChange, onBlur, options, placeholder, error, touched, required, id }) {
  const isValid = touched && value && !error;
  const isError = touched && error;
  const selectId = id || label.replace(/\s+/g, '-').toLowerCase();
  return (
    <div className="mb-5">
      <label htmlFor={selectId} className="block mb-2 font-bold text-sm text-slate-700">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <select
        id={selectId}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        className={`w-full px-4 py-3 rounded-xl text-sm font-medium border bg-white outline-none cursor-pointer transition-all ${
          isError ? 'border-red-500 focus:ring-4 focus:ring-red-500/20' : isValid ? 'border-green-500 focus:ring-4 focus:ring-green-500/20' : 'border-slate-300 focus:border-[#0B5ED7] focus:ring-4 focus:ring-[#0B5ED7]/20'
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
function Field({ label, value, onChange, onBlur, placeholder, error, touched, required, type = 'text', maxLength, note, extraClassName, id, name, min }) {
  const isValid = touched && value && !error;
  const isError = touched && error;
  const inputId = id || label.replace(/\s+/g, '-').toLowerCase();
  return (
    <div className="mb-5">
      <label htmlFor={inputId} className="block mb-2 font-bold text-sm text-slate-700">
        {label} {required && <span className="text-red-500">*</span>}
        {note && <span className="text-xs font-medium text-slate-500 ml-1.5">{note}</span>}
      </label>
      {type === 'textarea' ? (
        <textarea
          id={inputId}
          name={name}
          value={value} onChange={onChange} onBlur={onBlur} placeholder={placeholder} maxLength={maxLength} rows={3}
          className={`w-full px-4 py-3 rounded-xl text-sm font-medium border bg-white outline-none resize-y transition-all ${
            isError ? 'border-red-500 focus:ring-4 focus:ring-red-500/20' : isValid ? 'border-green-500 focus:ring-4 focus:ring-green-500/20' : 'border-slate-300 focus:border-[#0B5ED7] focus:ring-4 focus:ring-[#0B5ED7]/20'
          } ${extraClassName || ''}`}
        />
      ) : (
        <input
          id={inputId}
          name={name}
          type={type} value={value} onChange={onChange} onBlur={onBlur} placeholder={placeholder} maxLength={maxLength} min={min}
          className={`w-full px-4 py-3 rounded-xl text-sm font-medium border bg-white outline-none transition-all ${
            isError ? 'border-red-500 focus:ring-4 focus:ring-red-500/20' : isValid ? 'border-green-500 focus:ring-4 focus:ring-green-500/20' : 'border-slate-300 focus:border-[#0B5ED7] focus:ring-4 focus:ring-[#0B5ED7]/20'
          } ${extraClassName || ''}`}
        />
      )}
      <div className="flex justify-between">
        <FieldError msg={isError ? error : ''} />
        {maxLength && <span className={`text-xs font-semibold ml-auto mt-1 ${value?.length === maxLength ? 'text-green-600' : 'text-slate-400'}`}>{value?.length || 0}/{maxLength}</span>}
      </div>
    </div>
  );
}

// ── Order Type Card ──────────────────────────────────────────────────────────
// This is the actual chooser now — the two order types were previously
// decided before the cart even existed (Home/ProductCatalogue toggles).
// With one combined cart, this is the only place the choice is made.
function OrderTypeCard({ value, selected, onSelect, icon: Icon, labelEn, labelHi, subEn, subHi, lang }) {
  return (
    <button type="button" onClick={() => onSelect(value)} className={`
      w-full text-left cursor-pointer p-4 rounded-xl transition-all relative overflow-hidden border
      ${selected ? 'bg-[#EFF6FF] border-[#0B5ED7] shadow-sm' : 'bg-white border-slate-200 hover:border-[#0B5ED7]'}
    `}>
      <div className="flex items-start gap-3">
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-colors ${selected ? 'bg-[#0B5ED7]' : 'bg-slate-100'}`}>
          <Icon className={`h-5 w-5 ${selected ? 'text-white' : 'text-slate-500'}`} />
        </div>
        <div className="flex-1">
          <div className={`font-bold text-sm mb-1 ${selected ? 'text-[#083B8A]' : 'text-slate-900'}`}>
            {lang === 'en' ? labelEn : labelHi}
          </div>
          <div className="text-xs text-slate-500 font-medium">{lang === 'en' ? subEn : subHi}</div>
        </div>
        <div className={`w-5 h-5 rounded-full shrink-0 border-2 flex items-center justify-center transition-all ${selected ? 'bg-[#0B5ED7] border-[#0B5ED7]' : 'bg-transparent border-slate-300'}`}>
          {selected && <CheckCircle2 className="h-3 w-3 text-white" />}
        </div>
      </div>
    </button>
  );
}

// ════════════════════════════════════════════════════════════════════════════
export default function Checkout() {
  const { user } = useAuth();
  const { lang, t } = useLang();
  const { getEstimatedTotal, cart, clearCart, cartLoading } = useCart();
  const navigate = useNavigate();

  // Order type is now chosen here at checkout, not before the cart even
  // existed — the cart is a single combined list (see CartContext).
  const [orderType, setOrderType] = useState('now');

  const activeCart = cart;
  const subtotal   = getEstimatedTotal();

  // Custom/requirement items carry no price until a vendor/admin quotes them, so
  // getEstimatedTotal() (price * qty) already excludes them. subtotal === 0 here
  // means every item in the cart is still awaiting a quotation — there is nothing
  // confirmed to charge, so no payment should be collected yet (mirrors the
  // backend's isPendingQuotation check in addOrderItems). A mix of priced + custom
  // items keeps the normal payment flow for the priced portion.
  const pendingQuotationCount = activeCart.filter(item => !item.price).length;
  const isPendingQuotationOnly = subtotal === 0;

  // All countries with flag + dial code
  const allCountries = Country.getAllCountries();

  const [step, setStep] = useState(1);

  const [formData, setFormData] = useState({
    name: user?.name || '', mobile: user?.phone || '', country: user?.phoneCountry || 'IN', stateCode: '', city: '', pincode: '', address: '',
    deliveryDate: getTomorrowStr(),
    // A business customer already has their GSTIN saved on their profile
    // (Account Settings) — reuse it here instead of making them retype it on
    // every order. Still just a starting point: the toggle and field stay
    // fully editable, so a one-off personal order can turn it back off.
    gstNumber: user?.gstNumber || '', applyGst: !!user?.gstNumber,
  });

  useEffect(() => {
    if (user && !formData.name && !formData.mobile) {
      setFormData(prev => ({
        ...prev,
        name: user.name || '',
        mobile: user.phone || '',
        country: user.phoneCountry || prev.country
      }));
    }
    // user loads asynchronously (AuthContext resolves after this component's
    // first render) — the useState initializer above only catches the case
    // where `user` is already populated by then, so this effect fills in the
    // saved GSTIN the first time `user` actually arrives, same as name/mobile.
    if (user?.gstNumber && !formData.gstNumber) {
      setFormData(prev => ({ ...prev, gstNumber: user.gstNumber, applyGst: true }));
    }
  }, [user]);

  useEffect(() => {
    // Wait for the cart's own initial fetch before treating "empty" as real —
    // right after a refresh, cart starts as [] before that fetch resolves,
    // and this would otherwise bounce a refreshed Checkout page (with real
    // items) back to /cart before they'd even loaded.
    if (!cartLoading && activeCart.length === 0) {
      navigate('/cart');
    }
  }, [cartLoading, activeCart.length, navigate]);

  const [errors,  setErrors]  = useState({});
  const [touched, setTouched] = useState({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [pincodeStatus, setPincodeStatus] = useState({ loading: false, message: '' });

  // Derived lists
  const stateOptions = State.getStatesOfCountry(formData.country).map(s => ({
    value: s.isoCode, label: s.name
  }));
  const cityOptions = formData.stateCode
    ? City.getCitiesOfState(formData.country, formData.stateCode).map(c => ({ value: c.name, label: c.name }))
    : [];

  const validators = makeValidators(formData.country);

  // A mobile number already entered must be re-checked against the newly selected
  // country's rules, not silently left validated against the old one.
  useEffect(() => {
    if (touched.mobile) {
      setErrors(p => ({ ...p, mobile: makeValidators(formData.country).mobile(formData.mobile) }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.country]);

  const gstAmount  = formData.applyGst && !validators.gstNumber(formData.gstNumber)
    ? Math.round(subtotal * GST_RATE) : 0;
  const total   = subtotal + gstAmount;
  const advance = Math.round(total * 0.2);
  // Order Now is always 100% due immediately; Schedule for Later is always a
  // mandatory 20% advance — payment amount is a direct consequence of the
  // order-type choice now, not a separate pick (see task's two fixed layouts).
  const payableNow = orderType === 'now' ? total : advance;

  const set = (field, val) => {
    setFormData(p => ({ ...p, [field]: val }));
    if (touched[field] && validators[field]) {
      setErrors(p => ({ ...p, [field]: validators[field](val) }));
    }
  };

  // Same method as AccountSettings' profile address form: auto-fills state
  // & city from a 6-digit Indian PIN via the free India Post lookup. Only
  // fires for country 'IN' — postalpincode.in is India-only, and Checkout
  // (unlike that form) genuinely supports international shipping addresses.
  const lookupPincode = async (digits) => {
    setPincodeStatus({ loading: true, message: '' });
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${digits}`);
      const data = await res.json();
      const po = data?.[0]?.PostOffice?.[0];
      if (data?.[0]?.Status !== 'Success' || !po) {
        setPincodeStatus({ loading: false, message: lang === 'en' ? "Couldn't find this PIN code — fill state/city manually." : 'यह पिन कोड नहीं मिला — राज्य/शहर मैन्युअल रूप से भरें।' });
        return;
      }
      const matchedState = State.getStatesOfCountry('IN').find(s => s.name.toLowerCase() === po.State.toLowerCase());
      let matchedCity = '';
      if (matchedState && po.District) {
        const cities = City.getCitiesOfState('IN', matchedState.isoCode);
        const found = cities.find(c => c.name.toLowerCase() === po.District.toLowerCase());
        matchedCity = found ? found.name : '';
      }
      setFormData(p => ({
        ...p,
        stateCode: matchedState ? matchedState.isoCode : p.stateCode,
        city: matchedCity || p.city
      }));
      setErrors(p => ({ ...p, stateCode: matchedState ? '' : p.stateCode, city: matchedCity ? '' : p.city }));
      setPincodeStatus({
        loading: false,
        message: matchedCity
          ? (lang === 'en' ? 'State & city auto-filled.' : 'राज्य और शहर अपने आप भर गए।')
          : (lang === 'en' ? 'State auto-filled — please pick your city.' : 'राज्य अपने आप भर गया — कृपया अपना शहर चुनें।')
      });
    } catch {
      setPincodeStatus({ loading: false, message: lang === 'en' ? 'Auto-fill failed — fill manually.' : 'ऑटो-फिल विफल — मैन्युअल रूप से भरें।' });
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
  const [errorMsg, setErrorMsg] = useState('');

  // Generated once per checkout attempt and reused across retries/re-fires, so the
  // backend's per-user idempotency check (POST /api/orders) is the actual backstop
  // against a duplicate order — not just the disabled={isProcessing} button state,
  // which isn't guaranteed to be reflected in the DOM before a second rapid click
  // fires (e.g. two native click events dispatched in the same tick).
  const idempotencyKeyRef = useRef(null);
  if (!idempotencyKeyRef.current) idempotencyKeyRef.current = crypto.randomUUID();

  const handlePlaceOrder = async () => {
    if (!user) {
      navigate('/auth');
      return;
    }
    if (isProcessing) return;

    setIsProcessing(true);
    setErrorMsg('');

    try {
      // Map frontend cart items to API shape. Cart items have two possible shapes here:
      // freshly-added local items carry type:'catalog' with the product id on `id`
      // (CartContext's offline/pre-reload state), while items loaded from the
      // persisted API cart carry the backend's own type:'product' with the product id
      // on `productId`. Both represent a real catalog product and must be priced —
      // only true custom/requirement items (type:'custom') have no product/price.
      const payloadItems = activeCart.map(item => {
        const isCatalogProduct = item.type === 'catalog' || item.type === 'product';
        return {
          productId: isCatalogProduct ? (item.productId || item.id) : undefined,
          type: isCatalogProduct ? 'product' : 'custom',
          qty: item.qty,
          nameEn: item.nameEn,
          nameHi: item.nameHi,
          attachmentUrl: isCatalogProduct ? undefined : item.attachmentUrl,
        };
      });

      // Every priced order now pays via real (test-mode) Razorpay payments —
      // the order is created as normally-unpaid ('Payment Due') first, then
      // paid for separately below via the actual gateway. 'pay_now' collects
      // the full amount; 'scheduled' collects a 20% minimum first (see
      // razorpay/create) with the remaining 80% payable later from Order
      // Details, reusing the same Razorpay order (partial payments).
      const razorpayPaymentMethod = orderType === 'now' ? 'pay_now' : 'scheduled';
      const isOnlinePayment = !isPendingQuotationOnly;

      const res = await apiFetch('/orders', {
        method: 'POST',
        body: JSON.stringify({
          orderType,
          items: payloadItems,
          idempotencyKey: idempotencyKeyRef.current,
          shippingAddress: {
            name: formData.name,
            mobile: formData.mobile,
            country: formData.country,
            stateCode: formData.stateCode,
            city: formData.city,
            pincode: formData.pincode,
            address: formData.address,
            deliveryDate: formData.deliveryDate
          },
          applyGst: formData.applyGst,
          gstNumber: formData.applyGst ? formData.gstNumber : null,
          // Nothing is priced yet on a pending-quotation order — don't send a payment
          // method the backend would otherwise have to reject. Online methods are
          // paid for in a separate step right below, not at order-creation time.
          paymentMethod: null
        })
      });

      if (isOnlinePayment) {
        try {
          const createRes = await apiFetch(`/orders/${res.id}/razorpay/create`, {
            method: 'POST',
            body: JSON.stringify({ paymentMethod: razorpayPaymentMethod })
          });
          const paymentResponse = await openRazorpayCheckout({
            keyId: createRes.keyId,
            razorpayOrderId: createRes.razorpayOrderId,
            amount: createRes.amount,
            currency: createRes.currency,
            description: `Order ${res.id}`,
            prefill: { name: formData.name, contact: formData.mobile }
          });
          await apiFetch(`/orders/${res.id}/razorpay/verify`, {
            method: 'POST',
            body: JSON.stringify({ ...paymentResponse, paymentMethod: razorpayPaymentMethod })
          });
        } catch (payErr) {
          // Order already exists, just unpaid/partially paid. Let the customer
          // retry from the order page (OrderDetails offers a "Pay Remaining"
          // button) instead of losing the order or blocking navigation on a
          // cancelled/failed payment attempt.
          console.error('Razorpay payment did not complete:', payErr);
          alert(lang === 'en'
            ? "Payment didn't go through. Your order was placed — you can pay from Order Details."
            : 'पेमेंट पूरा नहीं हुआ। आपका ऑर्डर दर्ज हो गया है — आप ऑर्डर विवरण से पेमेंट कर सकते हैं।');
        }
      }

      // Navigate first, then clear the local cart — Checkout has its own
      // empty-cart guard effect (redirects to /cart) that's still mounted
      // and watching activeCart.length until this route change unmounts it.
      // Clearing the cart before navigating fires that guard first, racing
      // (and sometimes beating) this navigate call. clearCart isn't awaited
      // for the same reason: an in-flight await would still resolve, and
      // update cart state, while Checkout is the last-committed route.
      navigate('/order-confirmation', { state: { orderId: res.id } });
      clearCart().catch(err => console.error('Cart clear failed after order placed:', err));
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || 'Failed to place order');
    } finally {
      setIsProcessing(false);
    }
  };

  const selectedCountry = allCountries.find(c => c.isoCode === formData.country);
  const selectedState   = stateOptions.find(s => s.value === formData.stateCode);

  // ── STEP 2: REVIEW ─────────────────────────────────────────────────────────
  if (step === 2) {
    return (
      <div
        className="animate-in fade-in duration-300 fixed inset-x-0 z-20 bg-[var(--bg-color)] flex flex-col md:static md:z-auto md:bg-transparent md:block md:max-w-xl md:mx-auto md:pb-8"
        style={{ top: 'var(--topbar-height)', bottom: 'calc(var(--bottomnav-height) + env(safe-area-inset-bottom))' }}
      >
        <div className="flex-1 overflow-y-auto md:overflow-visible md:flex-none px-4 pt-4 md:px-0 md:pt-0 max-w-xl mx-auto w-full">
        <StepBar step={2} lang={lang} onBack={() => goToStep(1)} />
        <h1 className="text-2xl font-bold mb-2 text-slate-900">{lang === 'en' ? 'Review & Confirm' : 'रिव्यू और कन्फर्म'}</h1>
        <p className="text-slate-500 mb-6">{lang === 'en' ? 'Check all details before placing your order.' : 'ऑर्डर देने से पहले सभी विवरण जाँचें।'}</p>

        {/* Order type badge */}
        <div className={`flex items-start gap-3 p-4 rounded-xl mb-6 border shadow-sm ${orderType === 'now' ? 'bg-[#FFFBEB] border-[#FDE68A]' : 'bg-[#EFF6FF] border-[#BFDBFE]'}`}>
          <div className="mt-0.5">
            {orderType === 'now' ? <Zap className="w-5 h-5 text-amber-600" /> : <Clock className="w-5 h-5 text-blue-600" />}
          </div>
          <div>
            <div className={`font-bold ${orderType === 'now' ? 'text-amber-800' : 'text-[#1E40AF]'}`}>
              {orderType === 'now' ? (lang === 'en' ? 'Order Now — Immediate Dispatch' : 'अभी ऑर्डर — तत्काल डिस्पैच') : (lang === 'en' ? 'Schedule for Later' : 'बाद के लिए शेड्यूल')}
            </div>
            {orderType === 'later' && <div className="text-sm text-blue-700 font-semibold mt-1">{lang === 'en' ? 'Dispatch Date:' : 'डिस्पैच तारीख:'} {formatDateDMY(formData.deliveryDate)}</div>}
          </div>
        </div>

        {/* Delivery Details Card */}
        <Card className="p-5 mb-6">
          <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
            <h3 className="m-0 font-bold text-slate-900 text-lg">{t('deliveryDetails')}</h3>
            <Button variant="link" onClick={() => goToStep(1)} className="text-sm font-bold text-[#0B5ED7] p-0 h-auto">✎ {lang === 'en' ? 'Edit' : 'बदलें'}</Button>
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
            <div key={k} className="flex justify-between text-sm mb-2.5 gap-2">
              <span className="text-slate-500 shrink-0 min-w-[90px]">{k}</span>
              <span className="font-semibold text-slate-900 text-right">{v}</span>
            </div>
          ))}
        </Card>

        {/* Items Card */}
        <Card className="p-5 mb-6">
          <h3 className="mb-4 font-bold text-slate-900 text-lg pb-3 border-b border-slate-100">{lang === 'en' ? 'Items' : 'आइटम'}</h3>
          {activeCart.map((item, idx) => {
            const name = item.type === 'custom' ? item.name : (lang === 'en' ? item.nameEn : item.nameHi);
            return (
              <div key={idx} className={`flex justify-between text-sm mb-3 pb-3 ${idx < activeCart.length - 1 ? 'border-b border-dashed border-slate-200' : ''}`}>
                <span className="flex-1 text-slate-700 pr-4">{name} <span className="font-semibold">× {item.qty}</span></span>
                <span className="font-semibold text-slate-900">{item.price ? `₹${(item.price * item.qty).toLocaleString('en-IN')}` : '--'}</span>
              </div>
            );
          })}
          <div className="border-t border-slate-200 pt-4 mt-2">
            <div className="flex justify-between text-sm mb-2 text-slate-600">
              <span>{lang === 'en' ? 'Subtotal' : 'सबटोटल'}</span><span className="font-semibold">₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            {gstAmount > 0 && (
              <div className="flex justify-between text-sm mb-2 text-[#16A34A]">
                <span>GST 18% ({formData.gstNumber.toUpperCase()})</span><span className="font-bold">+ ₹{gstAmount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between font-black text-xl text-[#083B8A] pt-3 mt-2 border-t border-dashed border-slate-300">
              <span>{lang === 'en' ? 'Grand Total' : 'ग्रैंड टोटल'}</span><span>₹{total.toLocaleString('en-IN')}</span>
            </div>
          </div>
        </Card>

        {/* Payment Card Summary — a direct consequence of orderType, not a
            separate selection (see task's two fixed payment layouts). */}
        <Card className="p-5 mb-8">
          <div className="flex items-center gap-3 mb-4 pb-3 border-b border-slate-100">
            {!isPendingQuotationOnly && (
              <div className="bg-[#EFF6FF] p-2 rounded-lg">
                {orderType === 'now' ? <Zap className="h-5 w-5 text-[#0B5ED7]" /> : <Clock className="h-5 w-5 text-[#0B5ED7]" />}
              </div>
            )}
            <h3 className="m-0 text-slate-900 font-bold text-lg">{lang === 'en' ? 'Payment' : 'पेमेंट'}</h3>
            {!isPendingQuotationOnly && (
              <Button variant="link" onClick={() => goToStep(1)} className="ml-auto text-sm font-bold text-[#0B5ED7] p-0 h-auto">✎ {lang === 'en' ? 'Change' : 'बदलें'}</Button>
            )}
          </div>
          {isPendingQuotationOnly ? (
            <div className="flex items-start gap-2 text-sm">
              <span className="shrink-0">🟠</span>
              <p className="m-0 text-amber-700 font-medium leading-relaxed">
                {lang === 'en'
                  ? "Pending Quotation — no payment needed now. We'll share pricing before anything is charged."
                  : 'कोटेशन पेंडिंग — अभी पेमेंट की ज़रूरत नहीं। कुछ भी चार्ज होने से पहले हम कीमत भेजेंगे।'}
              </p>
            </div>
          ) : (
            <>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-slate-500">{lang === 'en' ? 'Payment Type' : 'पेमेंट प्रकार'}</span>
                <span className="font-bold text-slate-900">
                  {orderType === 'now'
                    ? (lang === 'en' ? 'Full Payment' : 'पूरा पेमेंट')
                    : (lang === 'en' ? 'Advance Payment' : 'अग्रिम पेमेंट')}
                </span>
              </div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-slate-500">{orderType === 'now' ? (lang === 'en' ? 'Amount Due' : 'बकाया अमाउंट') : (lang === 'en' ? 'Mandatory Payment' : 'ज़रूरी पेमेंट')}</span>
                <span className="font-bold text-slate-900">{orderType === 'now' ? '100%' : '20%'}</span>
              </div>
              {orderType === 'later' && (
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-slate-500">{lang === 'en' ? 'Remaining Amount' : 'बाकी अमाउंट'}</span>
                  <span className="font-bold text-slate-900">80%</span>
                </div>
              )}
              <div className="flex justify-between font-black text-lg mt-3 border-t border-dashed border-slate-200 pt-3 text-slate-900">
                <span>{lang === 'en' ? 'Pay Now' : 'अभी पेमेंट'}</span>
                <span>₹{payableNow.toLocaleString('en-IN')}</span>
              </div>
              {orderType === 'later' && (
                <div className="text-xs text-slate-500 mt-2 font-medium bg-slate-50 p-2 rounded-md leading-relaxed">
                  {lang === 'en'
                    ? `The dispatch date is when we ship your order — not necessarily your delivery date. Pay the remaining ₹${(total - advance).toLocaleString('en-IN')} any time before ${formatDateDMY(formData.deliveryDate)}; your order won't be dispatched until it's fully paid.`
                    : `डिस्पैच तारीख वह तारीख है जब हम आपका ऑर्डर भेजते हैं — यह ज़रूरी नहीं कि आपकी डिलीवरी तारीख हो। ${formatDateDMY(formData.deliveryDate)} से पहले किसी भी समय शेष ₹${(total - advance).toLocaleString('en-IN')} का पेमेंट करें; पूरा पेमेंट होने तक आपका ऑर्डर डिस्पैच नहीं होगा।`}
                </div>
              )}
              {pendingQuotationCount > 0 && (
                <div className="text-xs text-amber-700 mt-3 font-semibold bg-amber-50 p-2 rounded-md border border-amber-200">
                  🟠 {lang === 'en'
                    ? `${pendingQuotationCount} item(s) pending quotation — not included in this total yet.`
                    : `${pendingQuotationCount} आइटम कोटेशन के लिए पेंडिंग — अभी इस कुल राशि में शामिल नहीं हैं।`}
                </div>
              )}
            </>
          )}
        </Card>

        {/* errorMsg was being set on a failed order but never rendered anywhere —
            silently swallowing checkout failures. */}
        {errorMsg && (
          <div className="flex items-center gap-2 mb-3 p-3 bg-red-50 border border-red-200 rounded-xl text-sm font-semibold text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> {errorMsg}
          </div>
        )}
        </div>

        {/* Navigation */}
        <div className="flex gap-3 shrink-0 md:sticky md:bottom-4 mx-auto max-w-xl w-full z-10 bg-white p-3 rounded-2xl border border-slate-200 shadow-[0_8px_30px_rgba(0,0,0,0.12)]">
          <Button variant="outline" size="lg" onClick={() => goToStep(1)} className="font-bold shrink-0 h-14 rounded-xl border-slate-300 text-slate-700 hover:bg-slate-50">
            <ChevronLeft className="mr-1 h-5 w-5" /> {lang === 'en' ? 'Edit' : 'बदलें'}
          </Button>
          <Button size="lg" onClick={handlePlaceOrder} disabled={isProcessing} className="flex-1 font-bold h-14 rounded-xl bg-[#0B5ED7] hover:bg-[#083B8A] text-white">
            {isProcessing ? <span className="animate-pulse">{lang === 'en' ? 'Processing...' : 'प्रोसेस हो रहा है...'}</span> : <><CheckCircle2 className="mr-2 h-5 w-5" /> {t('placeOrder')} <ChevronRight className="ml-1 h-5 w-5" /></>}
          </Button>
        </div>
      </div>
    );
  }

  // ── STEP 1: DETAILS ────────────────────────────────────────────────────────
  return (
    <div
      className="animate-in fade-in duration-300 fixed inset-x-0 z-20 bg-[var(--bg-color)] flex flex-col md:static md:z-auto md:bg-transparent md:block md:max-w-xl md:mx-auto md:pb-8"
      style={{ top: 'var(--topbar-height)', bottom: 'calc(var(--bottomnav-height) + env(safe-area-inset-bottom))' }}
    >
      <div className="shrink-0 px-4 pt-4 md:px-0 md:pt-0 max-w-xl mx-auto w-full">
        <StepBar step={1} lang={lang} onBack={() => navigate(-1)} />
        <h1 className="text-2xl font-bold mb-2 text-slate-900">{t('checkout')}</h1>
        <p className="mb-6 text-slate-500 font-medium">
          {activeCart.length} {lang === 'en' ? 'item(s)' : 'आइटम'} • {lang === 'en' ? 'Subtotal' : 'सबटोटल'}: <strong className="text-slate-900 font-bold">₹{subtotal.toLocaleString('en-IN')}</strong>
        </p>
      </div>

      <form onSubmit={handleNext} noValidate className="flex-1 flex flex-col min-h-0 md:block md:flex-none">
        <div className="flex-1 overflow-y-auto md:overflow-visible md:flex-none px-4 md:px-0 max-w-xl mx-auto w-full">

        {/* ── ORDER TYPE ──────────────────────────────────────── */}
        <SectionTitle>📦 {lang === 'en' ? 'When should we dispatch this order?' : 'हम यह ऑर्डर कब डिस्पैच करें?'}</SectionTitle>
        <div className="flex flex-col gap-3 mb-2">
          <OrderTypeCard value="now" lang={lang}
            selected={orderType === 'now'}
            onSelect={setOrderType}
            icon={Zap}
            labelEn="Order Now" labelHi="अभी ऑर्डर करें"
            subEn="Immediate dispatch — pay 100% now"
            subHi="तत्काल डिस्पैच — अभी 100% पेमेंट करें"
          />
          <OrderTypeCard value="later" lang={lang}
            selected={orderType === 'later'}
            onSelect={setOrderType}
            icon={Clock}
            labelEn="Schedule for Later" labelHi="बाद के लिए शेड्यूल करें"
            subEn="Pick a dispatch date — pay 20% now, 80% before dispatch"
            subHi="डिस्पैच तारीख चुनें — अभी 20%, डिस्पैच से पहले शेष 80%"
          />
        </div>

        {/* ── GST ─────────────────────────────────────────────── */}
        <SectionTitle>🧾 GST {lang === 'en' ? 'Details (Optional)' : 'विवरण (वैकल्पिक)'}</SectionTitle>
        <Card className="flex items-center justify-between p-4 mb-4">
          <div>
            <span className="font-bold block text-sm text-slate-900">{lang === 'en' ? 'I have a GST Number' : 'मेरे पास GST नंबर है'}</span>
            <span className="text-xs text-slate-500 font-medium">{lang === 'en' ? '18% GST will be added to subtotal' : 'सबटोटल पर 18% GST जुड़ेगा'}</span>
          </div>
          <div onClick={() => setFormData(p => ({ ...p, applyGst: !p.applyGst }))} className={`w-14 h-8 rounded-full relative cursor-pointer transition-colors shrink-0 ${formData.applyGst ? 'bg-[#16A34A]' : 'bg-slate-200'}`}>
            <div className={`absolute top-1 w-6 h-6 rounded-full bg-white shadow transition-all ${formData.applyGst ? 'left-7' : 'left-1'}`} />
          </div>
        </Card>
        {formData.applyGst && (
          <div className="animate-in slide-in-from-top-2">
            <Field
              label="GST Number" required note="(15 characters — e.g. 27AAPFU0939F1ZV)"
              value={formData.gstNumber} maxLength={15}
              onChange={e => set('gstNumber', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15))}
              onBlur={() => blur('gstNumber')}
              error={errors.gstNumber} touched={touched.gstNumber}
              placeholder="27AAPFU0939F1ZV"
            />
            {formData.gstNumber && !errors.gstNumber && (
              <div className="bg-[#F0FDF4] border border-[#BBF7D0] p-4 rounded-xl mb-6 text-sm shadow-sm">
                <div className="flex justify-between mb-2"><span className="text-slate-600">Subtotal</span><span className="font-semibold text-slate-900">₹{subtotal.toLocaleString('en-IN')}</span></div>
                <div className="flex justify-between mb-2 text-[#16A34A]"><span>+ GST @ 18%</span><span className="font-bold">₹{Math.round(subtotal * GST_RATE).toLocaleString('en-IN')}</span></div>
                <div className="flex justify-between font-bold border-t border-[#BBF7D0] pt-3 mt-2 text-slate-900"><span>{lang === 'en' ? 'Total with GST' : 'GST सहित कुल'}</span><span className="text-lg">₹{(subtotal + Math.round(subtotal * GST_RATE)).toLocaleString('en-IN')}</span></div>
              </div>
            )}
          </div>
        )}

        {/* ── DISPATCH DATE ─────────────────────────────────────── */}
        {orderType === 'later' && (
          <>
            <SectionTitle>📅 {lang === 'en' ? 'Dispatch Schedule' : 'डिस्पैच शेड्यूल'}</SectionTitle>
            <Field type="date" label={lang === 'en' ? 'Requested Dispatch Date' : 'अनुरोधित डिस्पैच तारीख'} required
              value={formData.deliveryDate}
              onChange={e => set('deliveryDate', e.target.value)}
              onBlur={() => {}}
              error="" touched={false}
              extraClassName="cursor-pointer"
              min={getTomorrowStr()}
            />
            <p className="text-xs -mt-3 mb-2 text-slate-500 font-medium">
              {lang === 'en'
                ? "This is the date we dispatch your order, not necessarily your delivery date."
                : 'यह वह तारीख है जब हम आपका ऑर्डर डिस्पैच करते हैं, ज़रूरी नहीं कि यह डिलीवरी तारीख हो।'}
            </p>
            <p className="text-xs mb-5 text-amber-600 font-semibold bg-amber-50 p-2 rounded-lg border border-amber-100">
              ⚠ {lang === 'en' ? 'Earliest available dispatch date is tomorrow.' : 'उपलब्ध सबसे जल्दी डिस्पैच कल है।'}
            </p>
          </>
        )}

        {/* ── PAYMENT ──────────────────────────────────────────── */}
        <SectionTitle>💳 {lang === 'en' ? 'Payment' : 'पेमेंट'}</SectionTitle>
        {isPendingQuotationOnly ? (
          <div className="flex items-start gap-3 px-4 py-4 bg-amber-50 border border-amber-200 rounded-xl mb-3 shadow-sm">
            <HelpCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-amber-800 text-sm mb-1">
                🟠 {lang === 'en' ? 'Pending Quotation' : 'कोटेशन पेंडिंग'}
              </p>
              <p className="text-amber-700 text-xs font-medium m-0 leading-relaxed">
                {lang === 'en'
                  ? "This requirement doesn't have a confirmed price yet, so no payment is needed now. Our team will review it and share a quotation — you'll be able to pay once it's ready."
                  : 'इस ज़रूरत की कीमत अभी तय नहीं है, इसलिए अभी पेमेंट की ज़रूरत नहीं है। हमारी टीम रिव्यू करके कोटेशन भेजेगी — कोटेशन मिलने के बाद आप पेमेंट कर सकेंगे।'}
              </p>
            </div>
          </div>
        ) : (
          <>
            {pendingQuotationCount > 0 && (
              <div className="flex items-center gap-2 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl mb-3 text-xs shadow-sm">
                <HelpCircle className="h-4 w-4 text-amber-600 shrink-0" />
                <span className="text-amber-700 font-semibold">
                  {lang === 'en'
                    ? `${pendingQuotationCount} item(s) still need a quotation — the amount below only covers priced items and your final total may increase.`
                    : `${pendingQuotationCount} आइटम को अभी भी कोटेशन चाहिए — नीचे की राशि केवल कीमत वाले आइटम की है और फाइनल टोटल बढ़ सकती है।`}
                </span>
              </div>
            )}
            <Card className="p-4 mb-3">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-slate-500">{lang === 'en' ? 'Payment Type' : 'पेमेंट प्रकार'}</span>
                <span className="font-bold text-slate-900">
                  {orderType === 'now'
                    ? (lang === 'en' ? 'Full Payment' : 'पूरा पेमेंट')
                    : (lang === 'en' ? 'Advance Payment' : 'अग्रिम पेमेंट')}
                </span>
              </div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-slate-500">{orderType === 'now' ? (lang === 'en' ? 'Amount Due' : 'बकाया अमाउंट') : (lang === 'en' ? 'Mandatory Payment' : 'ज़रूरी पेमेंट')}</span>
                <span className="font-bold text-slate-900">{orderType === 'now' ? '100%' : '20%'} {lang === 'en' ? 'of Order Total' : 'टोटल का'}</span>
              </div>
              {orderType === 'later' && (
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-slate-500">{lang === 'en' ? 'Remaining Amount' : 'बाकी अमाउंट'}</span>
                  <span className="font-bold text-slate-900">80% {lang === 'en' ? 'before dispatch' : 'डिस्पैच से पहले'}</span>
                </div>
              )}
              {orderType === 'later' && (
                <p className="text-xs text-slate-500 mt-2 mb-0 leading-relaxed bg-slate-50 p-2 rounded-md">
                  {lang === 'en'
                    ? "The dispatch date is when we ship your order, not necessarily your delivery date. Pay the remaining amount any time before then — your order won't be dispatched until it's fully paid."
                    : 'डिस्पैच तारीख वह तारीख है जब हम आपका ऑर्डर भेजते हैं, ज़रूरी नहीं कि यह डिलीवरी तारीख हो। उससे पहले किसी भी समय बाकी अमाउंट का पेमेंट करें — पूरा पेमेंट होने तक आपका ऑर्डर डिस्पैच नहीं होगा।'}
                </p>
              )}
            </Card>
            <div className="flex items-center gap-2 px-4 py-3 bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl mb-2 text-sm shadow-sm">
              <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
              <span className="text-[#15803D] font-bold">
                {lang === 'en' ? 'Pay Now:' : 'अभी पेमेंट:'} ₹{payableNow.toLocaleString('en-IN')}
              </span>
            </div>
          </>
        )}

        {/* ── DELIVERY DETAILS ─────────────────────────────────── */}
        <SectionTitle>📍 {t('deliveryDetails')}</SectionTitle>

        <Field label={t('name')} required name="name" value={formData.name}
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
        <div className="mb-5">
          <label className="block mb-2 font-bold text-sm text-slate-700">
            {t('mobile')} <span className="text-red-500">*</span>
            <span className="text-xs font-medium text-slate-500 ml-1.5">
              {lang === 'en' ? '(auto-validates by country)' : '(देश अनुसार स्वतः जाँच)'}
            </span>
          </label>
          <div className={`flex rounded-xl overflow-hidden bg-white focus-within:ring-4 transition-all border ${
            touched.mobile && errors.mobile ? 'border-red-500 focus-within:ring-red-500/20' : touched.mobile && formData.mobile && !errors.mobile ? 'border-green-500 focus-within:ring-green-500/20' : 'border-slate-300 focus-within:border-[#0B5ED7] focus-within:ring-[#0B5ED7]/20'
          }`}>
            <div className="px-4 py-3 bg-slate-50 border-r border-slate-200 flex items-center gap-1.5 text-slate-700 text-sm font-bold shrink-0">
              <span>{selectedCountry?.flag || '🇮🇳'}</span>
              <span>+{selectedCountry?.phonecode || '91'}</span>
            </div>
            <input
              type="tel"
              name="mobile"
              id="mobile-number"
              maxLength={20}
              value={formData.mobile}
              onChange={e => set('mobile', normalizeNationalNumber(e.target.value, formData.country))}
              onBlur={() => blur('mobile')}
              placeholder={mobilePlaceholder(formData.country) || (lang === 'en' ? 'Phone number' : 'फ़ोन नंबर')}
              className="flex-1 px-4 py-3 border-none outline-none text-sm font-medium bg-transparent text-slate-900 placeholder:text-slate-400"
            />
          </div>
          {touched.mobile && errors.mobile && <FieldError msg={errors.mobile} />}
          {touched.mobile && !errors.mobile && formData.mobile && (
            <div className="flex items-center gap-1.5 text-green-600 text-xs mt-1.5 mb-2 font-bold">
              <CheckCircle2 className="h-4 w-4" /> {lang === 'en' ? 'Valid number' : 'सही नंबर'}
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
          <Field label={lang === 'en' ? 'City / Town / Village' : 'शहर / कस्बा / गाँव'} required name="city"
            value={formData.city}
            onChange={e => set('city', e.target.value)} onBlur={() => blur('city')}
            error={errors.city} touched={touched.city}
            placeholder={lang === 'en' ? 'Enter city, town or village' : 'शहर, कस्बा या गाँव'}
          />
        )}

        {/* Pincode */}
        <Field label={lang === 'en' ? 'PIN / ZIP Code' : 'पिन / ZIP कोड'} required name="pincode"
          type="tel" maxLength={10}
          value={formData.pincode}
          onChange={e => {
            const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
            set('pincode', digits);
            setPincodeStatus({ loading: false, message: '' });
            if (formData.country === 'IN' && digits.length === 6) lookupPincode(digits);
          }}
          onBlur={() => blur('pincode')}
          error={errors.pincode} touched={touched.pincode}
          placeholder={lang === 'en' ? 'e.g. 110001' : 'जैसे 110001'}
          note={lang === 'en' ? '(4–10 digits)' : '(4–10 अंक)'}
        />
        {formData.country === 'IN' && (pincodeStatus.loading || pincodeStatus.message) && (
          <p className="-mt-3 mb-4 text-xs font-medium" style={{ color: pincodeStatus.loading ? 'var(--text-muted)' : 'var(--primary-color)' }}>
            {pincodeStatus.loading ? (lang === 'en' ? 'Looking up PIN code...' : 'पिन कोड खोजा जा रहा है...') : pincodeStatus.message}
          </p>
        )}

        {/* Full address */}
        <Field label={t('address')} required name="address" type="textarea"
          value={formData.address}
          onChange={e => set('address', e.target.value)} onBlur={() => blur('address')}
          error={errors.address} touched={touched.address}
          placeholder={lang === 'en' ? 'House no., street, landmark...' : 'मकान नं., गली, लैंडमार्क...'}
        />

        {/* Error summary */}
        {submitAttempted && Object.values(errors).some(Boolean) && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 flex gap-3 items-start shadow-sm animate-in shake">
            <AlertCircle className="h-6 w-6 text-red-600 shrink-0" />
            <div>
              <div className="font-bold text-red-700 mb-1">
                {lang === 'en' ? 'Please fix the errors above to continue.' : 'जारी रखने के लिए ऊपर की गलतियाँ ठीक करें।'}
              </div>
              <div className="text-xs text-red-800 font-medium">
                {Object.values(errors).filter(Boolean).length} {lang === 'en' ? 'field(s) need attention' : 'फ़ील्ड में सुधार ज़रूरी है'}
              </div>
            </div>
          </div>
        )}
        </div>

        {/* Nav buttons */}
        <div className="flex gap-3 shrink-0 md:sticky md:bottom-4 mx-auto max-w-xl w-full z-10 bg-white p-3 rounded-2xl border border-slate-200 shadow-[0_8px_30px_rgba(0,0,0,0.12)]">
          {/* Back's default size="lg" padding (px-8) left too little room for
              Save & Review Order's own text on narrow phones (~375px and
              below, common across budget/mid Android — Redmi, Poco, A-series,
              etc.) — its flex-1 box ended up narrower than its own text,
              visually clipping it. Doesn't show up in page-level horizontal-
              overflow checks since it's a clip within existing layout
              bounds, not extra scrollable width. Trimmed Back's own padding
              (px-4) to free up real room, and let Save's text wrap to a
              second line as a hard backstop on anything narrower still. */}
          <Button type="button" variant="outline" size="lg" onClick={() => navigate(-1)} className="font-bold shrink-0 h-14 px-4 rounded-xl border-slate-300 text-slate-700 hover:bg-slate-50">
            <ChevronLeft className="mr-1 h-5 w-5" /> {lang === 'en' ? 'Back' : 'वापस'}
          </Button>
          <Button type="submit" size="lg" className="flex-1 font-bold h-14 rounded-xl bg-[#0B5ED7] hover:bg-[#083B8A] text-white whitespace-normal leading-tight px-3">
            {lang === 'en' ? 'Save & Review Order' : 'सेव करें और देखें'} <ChevronRight className="ml-1 h-5 w-5 inline shrink-0" />
          </Button>
        </div>
      </form>
    </div>
  );
}
