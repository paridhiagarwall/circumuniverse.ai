import { useNavigate, useLocation } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { apiFetch } from '../lib/api';
import { Button } from '../components/ui/Button';
import { CheckCircle2, Copy, ArrowRight, PackageOpen, Clock3 } from 'lucide-react';
import { useState, useEffect } from 'react';

// paymentStatus -> badge look + copy. Order Confirmation used to show a
// hardcoded "Payment Pending / our agent will contact you" message no
// matter what actually happened at checkout — including for an order that
// had just been paid in full via Razorpay seconds earlier, which is exactly
// the misleading state this page must never show again.
function statusPresentation(order, lang) {
  const isScheduled = order.orderType === 'later';
  if (order.paymentStatus === 'Paid') {
    return {
      tone: 'success',
      label: lang === 'en' ? 'Payment Successful' : 'पेमेंट सफल',
      body: lang === 'en'
        ? "You're all set. We'll notify you as soon as your order is dispatched."
        : 'सब तैयार है। ऑर्डर डिस्पैच होते ही हम आपको सूचित करेंगे।'
    };
  }
  if (order.paymentStatus === 'Advance Paid') {
    return {
      tone: 'success',
      label: lang === 'en' ? 'Advance Paid' : 'अग्रिम पेमेंट हुआ',
      body: lang === 'en'
        ? "Your 20% advance is paid. Pay the remaining amount any time before the dispatch date from Order Details — your order won't be dispatched until it's fully paid."
        : '20% अग्रिम पेमेंट हो गया। डिस्पैच तारीख से पहले किसी भी समय ऑर्डर विवरण से बाकी अमाउंट का पेमेंट करें — पूरा पेमेंट होने तक ऑर्डर डिस्पैच नहीं होगा।'
    };
  }
  if (order.paymentStatus === 'Pending Quotation') {
    return {
      tone: 'pending',
      label: lang === 'en' ? 'Pending Quotation' : 'कोटेशन पेंडिंग',
      body: lang === 'en'
        ? 'Our team will review your requirement and share pricing before anything is charged.'
        : 'हमारी टीम आपकी ज़रूरत की रिव्यू करके कीमत भेजेगी — कुछ भी चार्ज होने से पहले।'
    };
  }
  // Payment Due — either the customer hasn't paid yet, or the Razorpay attempt
  // at checkout failed/was cancelled. The order itself was still placed.
  return {
    tone: 'pending',
    label: lang === 'en' ? 'Payment Pending' : 'पेमेंट पेंडिंग है',
    body: lang === 'en'
      ? (isScheduled
        ? "Your order is placed, but the 20% advance hasn't gone through yet. Complete it any time from Order Details."
        : "Your order is placed, but payment hasn't gone through yet. Complete it any time from Order Details.")
      : (isScheduled
        ? 'आपका ऑर्डर दर्ज है, पर 20% अग्रिम पेमेंट अभी पूरा नहीं हुआ। ऑर्डर विवरण से कभी भी पूरा करें।'
        : 'आपका ऑर्डर दर्ज है, पर पेमेंट अभी पूरा नहीं हुआ। ऑर्डर विवरण से कभी भी पूरा करें।')
  };
}

export default function OrderConfirmation() {
  const { lang } = useLang();
  const navigate = useNavigate();
  const location = useLocation();
  const [copied, setCopied] = useState(false);
  const [order, setOrder] = useState(null);

  const orderId = location.state?.orderId || ('ORD-' + Math.floor(1000 + Math.random() * 9000));

  useEffect(() => {
    if (!location.state?.orderId) return;
    let cancelled = false;
    apiFetch(`/orders/${location.state.orderId}`)
      .then(data => { if (!cancelled) setOrder(data); })
      .catch(err => console.error('Failed to load order status:', err));
    return () => { cancelled = true; };
  }, [location.state?.orderId]);

  const handleCopy = () => {
    navigator.clipboard.writeText(orderId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // No orderId in nav state (e.g. a direct visit/refresh, state doesn't
  // survive that) — nothing to fetch, so don't spin forever; fall back to a
  // generic, non-misleading message instead of guessing a status.
  const presentation = order
    ? statusPresentation(order, lang)
    : !location.state?.orderId
    ? {
        tone: 'pending',
        label: lang === 'en' ? 'Order Placed' : 'ऑर्डर दर्ज हुआ',
        body: lang === 'en' ? 'Check My Orders for the latest status.' : 'लेटेस्ट स्टेटस के लिए मेरे ऑर्डर देखें।'
      }
    : null;

  return (
    <div className="animate-in fade-in flex flex-col items-center justify-center min-h-[70vh] text-center max-w-md mx-auto px-4 pb-16">

      <div className="relative mb-8 mt-8">
        <div className="w-24 h-24 bg-[#F0FDF4] rounded-full flex items-center justify-center shadow-sm border border-[#BBF7D0] z-10 relative">
          <CheckCircle2 className="w-12 h-12 text-[#16A34A]" />
        </div>
        <div className="absolute inset-0 bg-[#F0FDF4] rounded-full animate-ping opacity-20"></div>
      </div>

      <h1 className="text-3xl font-black text-slate-900 mb-2 tracking-tight">
        {lang === 'en' ? 'Order Confirmed!' : 'ऑर्डर कन्फर्म हो गया!'}
      </h1>

      <p className="text-slate-500 text-base font-medium mb-8">
        {lang === 'en'
          ? 'Thank you! Your requirements have been submitted.'
          : 'धन्यवाद! आपकी ज़रूरतें जमा कर दी गई हैं।'}
      </p>

      <div className="bg-white border border-slate-200 rounded-2xl w-full p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)] mb-8">
        <div className="flex flex-col items-center justify-center mb-6">
          <p className="text-slate-500 font-semibold text-sm mb-2 uppercase tracking-widest">Order ID</p>
          <div className="flex items-center justify-center gap-3 bg-slate-50 py-3 px-6 rounded-xl border border-slate-200 w-full">
            <h2 className="text-2xl font-black tracking-widest text-[#083B8A] m-0">{orderId}</h2>
            <button
              onClick={handleCopy}
              className={`p-2 rounded-lg transition-colors ${copied ? 'bg-[#16A34A] text-white' : 'bg-white text-slate-400 hover:text-[#0B5ED7] border border-slate-200 shadow-sm'}`}
            >
              {copied ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="pt-5 border-t border-dashed border-slate-200">
          {presentation ? (
            <>
              <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold text-xs mb-3 border ${
                presentation.tone === 'success' ? 'bg-[#F0FDF4] text-[#16A34A] border-[#BBF7D0]' : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}>
                {presentation.tone === 'success' ? <CheckCircle2 className="h-3.5 w-3.5" /> : (
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                  </span>
                )}
                {presentation.label}
              </div>
              <p className="text-slate-500 text-sm font-medium m-0 leading-relaxed">
                {presentation.body}
              </p>
            </>
          ) : (
            <div className="flex items-center justify-center gap-2 text-slate-400 text-sm font-medium">
              <Clock3 className="h-4 w-4 animate-pulse" />
              {lang === 'en' ? 'Checking order status…' : 'ऑर्डर का स्टेटस चेक हो रहा है…'}
            </div>
          )}
        </div>
      </div>

      <div className="w-full flex flex-col gap-3">
        <Button className="w-full h-14 text-base font-bold bg-[#0B5ED7] hover:bg-[#083B8A] text-white rounded-xl shadow-md" onClick={() => navigate('/orders')}>
          <PackageOpen className="w-5 h-5 mr-2" /> {lang === 'en' ? 'Track My Order' : 'मेरा ऑर्डर ट्रैक करें'}
        </Button>
        <Button variant="outline" className="w-full h-14 text-base font-bold bg-transparent border-none text-slate-500 hover:text-slate-900 hover:bg-slate-50" onClick={() => navigate('/')}>
          {lang === 'en' ? 'Back to Home' : 'होम पर वापस'} <ArrowRight className="w-5 h-5 ml-2" />
        </Button>
      </div>
    </div>
  );
}
