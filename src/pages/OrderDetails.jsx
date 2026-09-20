import { useParams, useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { apiFetch } from '../lib/api';
import { openRazorpayCheckout } from '../lib/razorpay';
import { formatIST, formatDateDMY } from '../lib/dateFormat';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/Button';
import Card from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { Receipt, PhoneCall, Calendar, CheckCircle2, Circle, Send, ThumbsUp, ThumbsDown, Clock3, AlertCircle, Paperclip, CalendarClock, Undo2 } from 'lucide-react';
import { useState, useEffect } from 'react';

// Short explainer shown under a not-yet-done "what's next" tracking step —
// the step label alone ("Remaining Payment Pending", "Ready to Dispatch")
// doesn't say what the customer should actually expect.
const TIMELINE_CAPTIONS = {
  remaining_payment_pending: { en: 'Pay the remaining amount any time before the dispatch date — your order won\'t be dispatched until it\'s fully paid.', hi: 'डिस्पैच तारीख से पहले किसी भी समय बाकी अमाउंट का पेमेंट करें — पूरा पेमेंट होने तक ऑर्डर डिस्पैच नहीं होगा।' },
  ready_to_dispatch: { en: 'You\'ll be notified once your order is dispatched.', hi: 'ऑर्डर डिस्पैच होते ही आपको सूचित किया जाएगा।' },
};

const statusColors = {
  'Delivered': { bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]' },
  'Processing': { bg: 'bg-[#EFF6FF]', text: 'text-[#0B5ED7]' },
  'Pending': { bg: 'bg-amber-50', text: 'text-amber-700' },
  'Dispatched': { bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]' },
  'Cancelled': { bg: 'bg-slate-100', text: 'text-slate-600' }
};

// Status badge colors specifically for a Quotation record (distinct from order-level
// status/paymentStatus) — deliberately explicit text + color per Q8, never a bare amount.
const QUOTATION_STATUS_STYLE = {
  Provided: { bg: 'bg-amber-50', text: 'text-amber-700', en: 'Quotation Provided', hi: 'कोटेशन भेजा गया' },
  Accepted: { bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]', en: 'Quotation Accepted', hi: 'कोटेशन एक्सेप्टेड' },
  Rejected: { bg: 'bg-red-50', text: 'text-red-600', en: 'Quotation Rejected', hi: 'कोटेशन रिजेक्टेड' },
  Expired: { bg: 'bg-slate-100', text: 'text-slate-600', en: 'Quotation Expired', hi: 'कोटेशन एक्सपायर्ड' },
  Superseded: { bg: 'bg-slate-100', text: 'text-slate-500', en: 'Superseded', hi: 'बदल दिया गया' }
};

// ── Quotation panel for a single custom item ────────────────────────────────
function QuotationPanel({ item, order, isAdmin, isOwner, lang, onChanged }) {
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Admin form state
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const loadHistory = async () => {
    try {
      const data = await apiFetch(`/orders/${order.id}/items/${item.id}/quotations`);
      setHistory(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadHistory(); }, [item.id]);

  const active = history?.find(q => q.status === 'Provided');
  const latest = history?.[0];
  const isExpired = active && new Date(active.expiresAt) < new Date();

  const runAction = async (fn) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      await loadHistory();
      await onChanged(); // refresh the parent order (total/paymentStatus/timeline)
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = () => runAction(() =>
    apiFetch(`/orders/${order.id}/items/${item.id}/quotations/${active.id}/accept`, { method: 'POST' })
  );
  const handleReject = () => runAction(() =>
    apiFetch(`/orders/${order.id}/items/${item.id}/quotations/${active.id}/reject`, { method: 'POST' })
  );
  const handleQuote = (e) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!amt || amt <= 0) { setError(lang === 'en' ? 'Enter an amount greater than ₹0.' : '₹0 से ज़्यादा अमाउंट डालें।'); return; }
    runAction(async () => {
      await apiFetch(`/orders/${order.id}/items/${item.id}/quotations`, {
        method: 'POST', body: JSON.stringify({ quotedAmount: amt, adminNote: note || undefined })
      });
      setAmount(''); setNote('');
    });
  };

  if (loading) return <p className="text-xs text-slate-400 font-medium">{lang === 'en' ? 'Loading quotation…' : 'कोटेशन लोड हो रहा है…'}</p>;

  const isLocked = item.price !== null; // accepted — never requotable (decision B)

  return (
    <div className="mt-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
      {isLocked ? (
        <div className="flex items-center gap-2 text-sm">
          <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
          <span className="font-bold text-slate-900">
            {lang === 'en' ? 'Quotation Accepted' : 'कोटेशन एक्सेप्टेड'} — ₹{item.price.toLocaleString('en-IN')} {lang === 'en' ? 'per unit' : 'प्रति यूनिट'}
          </span>
        </div>
      ) : active && !isExpired ? (
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${QUOTATION_STATUS_STYLE.Provided.bg} ${QUOTATION_STATUS_STYLE.Provided.text}`}>
              🟡 {lang === 'en' ? QUOTATION_STATUS_STYLE.Provided.en : QUOTATION_STATUS_STYLE.Provided.hi}
            </span>
            <span className="text-[11px] text-slate-500 font-semibold">v{active.version}</span>
          </div>
          <p className="text-lg font-black text-slate-900 mb-1">₹{active.quotedAmount.toLocaleString('en-IN')} <span className="text-xs font-semibold text-slate-500">{lang === 'en' ? '/ unit' : '/ यूनिट'}</span></p>
          {active.adminNote && <p className="text-xs text-slate-600 mb-1">{active.adminNote}</p>}
          <p className="text-xs text-slate-400 font-medium mb-3">
            {lang === 'en' ? 'Quoted on' : 'दिनांक'} {formatIST(active.createdAt)}
            {' · '}{lang === 'en' ? 'Expires' : 'एक्सपायरी'} {formatIST(active.expiresAt)}
          </p>
          {isOwner && !isAdmin && (
            <div className="flex gap-2">
              <Button size="sm" disabled={busy} onClick={handleAccept} className="flex-1 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs h-9 rounded-lg">
                <ThumbsUp className="w-3.5 h-3.5 mr-1.5" /> {lang === 'en' ? 'Accept' : 'एक्सेप्ट करें'}
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={handleReject} className="flex-1 border-red-200 text-red-600 hover:bg-red-50 font-bold text-xs h-9 rounded-lg">
                <ThumbsDown className="w-3.5 h-3.5 mr-1.5" /> {lang === 'en' ? 'Reject' : 'रिजेक्ट करें'}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2 text-sm">
          <Clock3 className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="font-semibold text-amber-700">
            {latest?.status === 'Rejected'
              ? (lang === 'en' ? 'Quotation rejected — awaiting a revised quotation.' : 'कोटेशन रिजेक्टेड — नई कोटेशन का इंतज़ार।')
              : (isExpired || latest?.status === 'Expired')
              ? (lang === 'en' ? 'Quotation expired — awaiting a new quotation.' : 'कोटेशन एक्सपायर्ड — नई कोटेशन का इंतज़ार।')
              : (lang === 'en' ? 'Pending Quotation — awaiting admin pricing.' : 'कोटेशन पेंडिंग — एडमिन की कीमत का इंतज़ार।')}
          </span>
        </div>
      )}

      {/* Version history, always visible for transparency */}
      {history && history.length > 0 && (
        <details className="mt-2">
          <summary className="text-[11px] text-slate-400 font-semibold cursor-pointer select-none">
            {lang === 'en' ? `Quotation history (${history.length})` : `कोटेशन इतिहास (${history.length})`}
          </summary>
          <div className="mt-1.5 flex flex-col gap-1">
            {history.map(q => {
              const s = QUOTATION_STATUS_STYLE[q.status] || QUOTATION_STATUS_STYLE.Provided;
              return (
                <div key={q.id} className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">v{q.version} · ₹{q.quotedAmount.toLocaleString('en-IN')}</span>
                  <span className={`${s.bg} ${s.text} px-1.5 py-0.5 rounded font-bold text-[10px] uppercase`}>{lang === 'en' ? s.en : s.hi}</span>
                </div>
              );
            })}
          </div>
        </details>
      )}

      {/* Admin: provide/revise quotation, only while not yet accepted */}
      {isAdmin && !isLocked && (
        <form onSubmit={handleQuote} className="mt-3 pt-3 border-t border-slate-200 flex flex-col gap-2">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            {active && !isExpired ? (lang === 'en' ? 'Revise Quotation (Admin)' : 'कोटेशन रिवाइज़ करें') : (lang === 'en' ? 'Provide Quotation (Admin)' : 'कोटेशन भेजें')}
          </p>
          <div className="flex gap-2">
            <input type="number" min="1" step="1" value={amount} onChange={e => setAmount(e.target.value)}
              placeholder={lang === 'en' ? 'Amount per unit (₹)' : 'प्रति यूनिट अमाउंट (₹)'}
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-[#0B5ED7]/20 focus:border-[#0B5ED7]" />
            <Button type="submit" size="sm" disabled={busy} className="bg-[#0B5ED7] hover:bg-[#083B8A] text-white font-bold text-xs h-auto px-4 rounded-lg">
              <Send className="w-3.5 h-3.5 mr-1.5" /> {lang === 'en' ? 'Send' : 'भेजें'}
            </Button>
          </div>
          <input type="text" value={note} onChange={e => setNote(e.target.value)}
            placeholder={lang === 'en' ? 'Note to customer (optional)' : 'ग्राहक के लिए नोट (वैकल्पिक)'}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-[#0B5ED7]/20 focus:border-[#0B5ED7]" />
        </form>
      )}

      {error && (
        <div className="flex items-center gap-1.5 text-red-600 text-xs mt-2 font-semibold">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {error}
        </div>
      )}
    </div>
  );
}

export default function OrderDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lang, t } = useLang();
  const { user } = useAuth();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState('');

  // Reschedule (dispatch date) state
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduling, setRescheduling] = useState(false);
  const [rescheduleError, setRescheduleError] = useState('');
  const [showRescheduleForm, setShowRescheduleForm] = useState(false);

  // Admin refund state
  const [refunding, setRefunding] = useState(false);
  const [refundError, setRefundError] = useState('');
  const [confirmRefundOpen, setConfirmRefundOpen] = useState(false);

  const loadOrder = async () => {
    try {
      const data = await apiFetch(`/orders/${id}`);
      setOrder(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      navigate('/auth');
      return;
    }
    loadOrder();
  }, [id, user, navigate]);

  if (loading) return <div className="p-12 text-center text-slate-500">Loading order...</div>;
  if (!order) return <div className="p-12 text-center text-slate-500">Order not found</div>;

  const sc = statusColors[order.status] || statusColors['Pending'];
  const isAdmin = user?.role === 'admin';
  const isOwner = order.userId === user?.id;

  // Payment method is no longer a user choice here — it's a direct consequence
  // of the order's own orderType, same as at checkout. An 'now' order still
  // owing money pays the full remainder in one shot; a 'later' order reuses
  // the same Razorpay order via partial payments (backend handles the reuse).
  const razorpayPaymentMethod = order?.orderType === 'now' ? 'pay_now' : 'scheduled';

  const handlePay = async () => {
    setPaying(true);
    setPayError('');
    try {
      // Real (test-mode) Razorpay payment — same create-order/checkout/verify
      // dance Checkout.jsx uses, just for an order that's already placed.
      const createRes = await apiFetch(`/orders/${order.id}/razorpay/create`, {
        method: 'POST', body: JSON.stringify({ paymentMethod: razorpayPaymentMethod })
      });
      const paymentResponse = await openRazorpayCheckout({
        keyId: createRes.keyId,
        razorpayOrderId: createRes.razorpayOrderId,
        amount: createRes.amount,
        currency: createRes.currency,
        description: `Order ${order.id}`,
        prefill: { name: order.shippingAddress?.name, contact: order.shippingAddress?.mobile }
      });
      await apiFetch(`/orders/${order.id}/razorpay/verify`, {
        method: 'POST', body: JSON.stringify({ ...paymentResponse, paymentMethod: razorpayPaymentMethod })
      });
      await loadOrder();
    } catch (err) {
      setPayError(err.message);
    } finally {
      setPaying(false);
    }
  };

  const handleReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleDate) return;
    setRescheduling(true);
    setRescheduleError('');
    try {
      await apiFetch(`/orders/${order.id}/reschedule`, {
        method: 'PUT', body: JSON.stringify({ deliveryDate: rescheduleDate })
      });
      setShowRescheduleForm(false);
      setRescheduleDate('');
      await loadOrder();
    } catch (err) {
      setRescheduleError(err.message);
    } finally {
      setRescheduling(false);
    }
  };

  const handleRefund = async () => {
    setConfirmRefundOpen(false);
    setRefunding(true);
    setRefundError('');
    try {
      await apiFetch(`/orders/${order.id}/refund`, { method: 'POST', body: JSON.stringify({}) });
      await loadOrder();
    } catch (err) {
      setRefundError(err.message);
    } finally {
      setRefunding(false);
    }
  };

  return (
    <div className="animate-in fade-in max-w-3xl mx-auto pb-20">
      {/* Header */}
      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 mb-1">{order.id}</h1>
          <p className="text-sm font-semibold text-slate-500 m-0">
            {lang === 'en' ? 'Placed on' : 'दिनांक'} {formatIST(order.createdAt)}
          </p>
        </div>
        <span className={`${sc.bg} ${sc.text} px-3 py-1.5 rounded-lg font-bold text-xs uppercase tracking-wider`}>
          {lang === 'en' ? order.status : order.statusHi}
        </span>
      </div>

      {/* Tracking Timeline */}
      <Card className="p-5 md:p-6 mb-4">
        <h3 className="text-lg font-bold text-slate-900 mb-5 pb-3 border-b border-slate-100">{lang === 'en' ? 'Order Tracking' : 'ऑर्डर ट्रैकिंग'}</h3>
        <div className="flex flex-col">
          {order.timeline?.map((step, idx) => (
            <div key={idx} className="flex gap-4">
              <div className="flex flex-col items-center">
                <div className={`mt-0.5 ${step.done ? 'text-[#16A34A]' : 'text-slate-300'}`}>
                  {step.done ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                </div>
                {idx < order.timeline.length - 1 && (
                  <div className={`w-0.5 h-8 my-1 rounded-full ${order.timeline[idx + 1].done ? 'bg-[#16A34A]' : 'bg-slate-200'}`} />
                )}
              </div>
              <div className={`pb-${idx < order.timeline.length - 1 ? '6' : '0'}`}>
                <p className={`m-0 mb-0.5 text-sm md:text-base ${step.done ? 'font-bold text-slate-900' : 'font-medium text-slate-500'}`}>
                  {lang === 'en' ? step.label : step.labelHi}
                </p>
                {step.date && <p className="text-xs text-slate-400 font-medium m-0">{formatIST(step.date)}</p>}
                {!step.done && TIMELINE_CAPTIONS[step.status] && (
                  <p className="text-xs text-slate-400 font-medium m-0 mt-0.5 max-w-xs">
                    {lang === 'en' ? TIMELINE_CAPTIONS[step.status].en : TIMELINE_CAPTIONS[step.status].hi}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Delivery Info */}
      <Card className="p-5 mb-4">
        <h3 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100">{lang === 'en' ? 'Delivery Details' : 'डिलीवरी डिटेल्स'}</h3>
        <div className="flex flex-col gap-4">
          <div className="flex gap-3 items-start">
            <div className="bg-slate-50 p-2 rounded-lg">
              <Calendar className="w-5 h-5 text-slate-500" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 mb-1">{lang === 'en' ? 'Dispatch Date' : 'डिस्पैच तारीख'}</p>
              <p className="font-bold text-slate-900 text-sm m-0">{order.deliveryDate ? formatDateDMY(order.deliveryDate) : (lang === 'en' ? 'Not specified' : 'तय नहीं')}</p>
              {order.orderType === 'later' && (
                <p className="text-xs text-slate-400 font-medium m-0 mt-1">
                  {lang === 'en' ? 'The date we dispatch your order, not necessarily your delivery date.' : 'यह वह तारीख है जब हम ऑर्डर डिस्पैच करते हैं, ज़रूरी नहीं कि डिलीवरी तारीख हो।'}
                </p>
              )}
            </div>
          </div>

          {/* Reschedule — only for scheduled orders not yet dispatched/cancelled,
              capped server-side at 2 uses (rescheduleCount). */}
          {isOwner && order.orderType === 'later' && !['Dispatched', 'Delivered', 'Cancelled'].includes(order.status) && (
            <div className="bg-slate-50 p-4 rounded-lg">
              <div className="flex justify-between items-center">
                <p className="text-xs font-semibold text-slate-500 m-0">
                  {lang === 'en' ? `Reschedules used: ${order.rescheduleCount ?? 0} of 2` : `रीशेड्यूल इस्तेमाल हुए: ${order.rescheduleCount ?? 0} / 2`}
                </p>
                {(order.rescheduleCount ?? 0) < 2 && !showRescheduleForm && (
                  <Button variant="link" onClick={() => setShowRescheduleForm(true)} className="text-xs font-bold text-[#0B5ED7] p-0 h-auto">
                    <CalendarClock className="w-3.5 h-3.5 mr-1 inline" /> {lang === 'en' ? 'Reschedule' : 'रीशेड्यूल करें'}
                  </Button>
                )}
              </div>
              {showRescheduleForm && (
                <form onSubmit={handleReschedule} className="flex gap-2 mt-3">
                  <input type="date" required min={new Date(Date.now() + 86400000).toISOString().slice(0, 10)}
                    value={rescheduleDate} onChange={e => setRescheduleDate(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-[#0B5ED7]/20 focus:border-[#0B5ED7]" />
                  <Button type="submit" size="sm" disabled={rescheduling} className="bg-[#0B5ED7] hover:bg-[#083B8A] text-white font-bold text-xs h-auto px-4 rounded-lg">
                    {rescheduling ? (lang === 'en' ? 'Saving…' : 'सेव हो रहा है…') : (lang === 'en' ? 'Confirm' : 'कन्फर्म करें')}
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => { setShowRescheduleForm(false); setRescheduleError(''); }} className="text-xs h-auto px-3 rounded-lg">
                    {lang === 'en' ? 'Cancel' : 'रद्द करें'}
                  </Button>
                </form>
              )}
              {rescheduleError && (
                <div className="flex items-center gap-1.5 text-red-600 text-xs mt-2 font-semibold">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {rescheduleError}
                </div>
              )}
            </div>
          )}

          {order.shippingAddress && (
            <div className="bg-slate-50 p-4 rounded-lg">
              <p className="font-bold text-slate-900 text-sm mb-1">{order.shippingAddress.name} ({order.shippingAddress.mobile})</p>
              <p className="text-sm text-slate-600 m-0">
                {order.shippingAddress.address}<br />
                {order.shippingAddress.city}, {order.shippingAddress.stateCode} {order.shippingAddress.pincode}<br />
                {order.shippingAddress.country}
              </p>
              {order.gstNumber && (
                <div className="mt-2 pt-2 border-t border-slate-200">
                  <p className="text-xs font-semibold text-slate-500 m-0">GST: <span className="font-bold text-slate-900">{order.gstNumber}</span></p>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Items */}
      <Card className="p-5 mb-4">
        <h3 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100">{t('productDetails')}</h3>
        <div className="flex flex-col gap-3">
          {order.items.map((item, idx) => (
            <div key={idx} className={idx !== order.items.length - 1 ? 'pb-3 border-b border-dashed border-slate-200' : ''}>
              <div className="flex justify-between">
                <div>
                  <p className="font-bold text-slate-900 text-sm mb-1">{lang === 'en' ? item.nameEn : item.nameHi}</p>
                  <p className="text-xs font-semibold text-slate-500 m-0">{item.catName && `${item.catName} • ${item.subcatName} • `}Qty: {item.qty}</p>
                  {item.type === 'custom' && item.attachmentUrl && (
                    <a
                      href={item.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5ED7] hover:underline mt-1"
                    >
                      <Paperclip className="w-3 h-3" /> {lang === 'en' ? 'View attachment' : 'अटैचमेंट देखें'}
                    </a>
                  )}
                </div>
                <p className="font-bold text-slate-900 m-0 whitespace-nowrap">
                  {item.price !== null ? `₹${(item.price * item.qty).toLocaleString('en-IN')}` : (lang === 'en' ? 'Pending Quotation' : 'कोटेशन पेंडिंग')}
                </p>
              </div>
              {item.type === 'custom' && (isOwner || isAdmin) && (
                <QuotationPanel item={item} order={order} isAdmin={isAdmin} isOwner={isOwner} lang={lang} onChanged={loadOrder} />
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Payment Summary */}
      <Card className="p-5 mb-6">
        <h3 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100">{lang === 'en' ? 'Payment Summary' : 'पेमेंट समरी'}</h3>
        {order.paymentStatus === 'Pending Quotation' ? (
          <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3">
            <span className="shrink-0">🟠</span>
            <p className="m-0 text-sm font-semibold text-amber-700 leading-relaxed">
              {lang === 'en'
                ? "Pending Quotation — our team is preparing your pricing. No payment is due yet."
                : 'कोटेशन पेंडिंग — हमारी टीम कीमत तैयार कर रही है। अभी कोई पेमेंट देय नहीं है।'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500 font-medium">{lang === 'en' ? 'Order Total' : 'टोटल अमाउंट'}</span>
              <span className="font-bold text-slate-900">₹{order.total.toLocaleString('en-IN')}</span>
            </div>
            {order.advance > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-slate-500 font-medium">{t('advancePayment')}</span>
                <span className="font-bold text-[#16A34A]">- ₹{order.advance.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="border-t border-dashed border-slate-200 pt-3 mt-1 flex justify-between items-center">
              <span className="font-bold text-slate-900">{lang === 'en' ? 'Balance Due' : 'बाकी अमाउंट'}</span>
              <span className="font-black text-xl text-[#083B8A]">₹{(order.total - order.advance).toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between items-center mt-2">
              <span className="text-xs font-semibold text-slate-500">{lang === 'en' ? 'Payment Method' : 'पेमेंट मेथड'}</span>
              <span className="text-xs font-bold text-slate-700 bg-slate-50 px-2 py-1 rounded">{order.paymentMethod}</span>
            </div>
            {order.hasPendingQuotationItems && (
              <div className="text-xs text-amber-700 font-semibold bg-amber-50 p-2 rounded-md border border-amber-200 mt-1">
                🟠 {lang === 'en'
                  ? `${order.pendingQuotationItemsCount} item(s) pending quotation — not yet included in this total.`
                  : `${order.pendingQuotationItemsCount} आइटम कोटेशन के पेंडिंग — अभी इस टोटल अमाउंट में शामिल नहीं हैं।`}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Complete Payment — only once the backend confirms every quotation is resolved
          and the order hasn't already been paid in full. The button is a convenience
          only; razorpay/verify independently re-validates all of this server-side.
          A single dynamic button now, not a method picker — Order Now always owes
          the full remainder; Schedule for Later always owes whatever's still due
          of the 80% (Razorpay's own partial-payment tracking on the reused order
          decides the exact amount actually charged). */}
      {isOwner && order.paymentEligible && (() => {
        const remaining = order.total - order.advance;
        const isScheduled = order.orderType === 'later';
        return (
          <Card variant="elevated" className="border-[#BFDBFE] p-5 mb-6">
            <h3 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100">
              {isScheduled && order.advance > 0
                ? (lang === 'en' ? 'Pay Remaining Amount' : 'बाकी अमाउंट का पेमेंट करें')
                : (lang === 'en' ? 'Complete Payment' : 'पेमेंट पूरा करें')}
            </h3>
            {payError && (
              <div className="flex items-center gap-1.5 text-red-600 text-xs mb-3 font-semibold">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {payError}
              </div>
            )}
            <Button onClick={handlePay} disabled={paying} className="w-full h-12 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold rounded-xl">
              {paying
                ? (lang === 'en' ? 'Processing…' : 'प्रोसेस हो रहा है…')
                : isScheduled && order.advance > 0
                ? (lang === 'en' ? `Pay Remaining ₹${remaining.toLocaleString('en-IN')}` : `शेष ₹${remaining.toLocaleString('en-IN')} पेमेंट करें`)
                : (lang === 'en' ? `Pay ₹${remaining.toLocaleString('en-IN')} Now` : `अभी ₹${remaining.toLocaleString('en-IN')} पेमेंट करें`)}
            </Button>
          </Card>
        );
      })()}

      {/* Admin refund — case-by-case, admin decides; only ever available on a
          cancelled order that actually took a captured payment. */}
      {isAdmin && order.status === 'Cancelled' && order.advance > 0 && order.paymentStatus !== 'Refunded' && (
        <Card className="p-5 mb-6">
          <h3 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100">{lang === 'en' ? 'Admin: Refund' : 'एडमिन: रिफंड'}</h3>
          <p className="text-sm text-slate-600 mb-4">
            {lang === 'en'
              ? `₹${order.advance.toLocaleString('en-IN')} was paid on this cancelled order. Refunds are issued case-by-case.`
              : `इस रद्द किए गए ऑर्डर पर ₹${order.advance.toLocaleString('en-IN')} का पेमेंट हुआ था। रिफंड केस-दर-केस जारी किए जाते हैं।`}
          </p>
          {refundError && (
            <div className="flex items-center gap-1.5 text-red-600 text-xs mb-3 font-semibold">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {refundError}
            </div>
          )}
          <Button onClick={() => setConfirmRefundOpen(true)} disabled={refunding} variant="outline" className="w-full h-12 border-red-200 text-red-600 hover:bg-red-50 font-bold rounded-xl">
            <Undo2 className="w-4 h-4 mr-2" /> {refunding ? (lang === 'en' ? 'Processing…' : 'प्रोसेस हो रहा है…') : (lang === 'en' ? `Issue Refund — ₹${order.advance.toLocaleString('en-IN')}` : `रिफंड जारी करें — ₹${order.advance.toLocaleString('en-IN')}`)}
          </Button>
          <ConfirmDialog
            open={confirmRefundOpen}
            title={lang === 'en' ? 'Issue refund?' : 'रिफंड जारी करें?'}
            message={lang === 'en' ? `This will refund ₹${order.advance.toLocaleString('en-IN')} to the customer via Razorpay. This cannot be undone.` : `यह ग्राहक को Razorpay के ज़रिए ₹${order.advance.toLocaleString('en-IN')} रिफंड करेगा। इसे अनडू नहीं किया जा सकता।`}
            confirmLabel={lang === 'en' ? 'Refund' : 'रिफंड करें'}
            cancelLabel={lang === 'en' ? 'Cancel' : 'रद्द करें'}
            onConfirm={handleRefund}
            onCancel={() => setConfirmRefundOpen(false)}
          />
        </Card>
      )}

      <div className="flex flex-col md:flex-row gap-3">
        <Button className="flex-1 h-14 text-base font-bold bg-[#0B5ED7] hover:bg-[#083B8A] text-white rounded-xl shadow-md" onClick={() => navigate(`/invoice/${order.id}`)}>
          <Receipt className="w-5 h-5 mr-2" /> {t('invoice')}
        </Button>
        <Button variant="outline" onClick={() => navigate('/help')} className="flex-1 h-14 text-base font-bold bg-white hover:bg-slate-50 border-slate-300 text-slate-700 rounded-xl shadow-sm">
          <PhoneCall className="w-5 h-5 mr-2" /> {t('contactSupport')}
        </Button>
      </div>
    </div>
  );
}
