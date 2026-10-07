import { useParams, useNavigate } from 'react-router-dom';
import { apiFetch, openAttachment } from '../lib/api';
import { openRazorpayCheckout } from '../lib/razorpay';
import { formatIST, formatDateDMY } from '../lib/dateFormat';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { Button } from '../components/ui/Button';
import Card from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import OrderSupportThread from '../components/OrderSupportThread';
import { loadPublicSettings } from '../lib/publicSettings';
import { Receipt, PhoneCall, Calendar, CheckCircle2, Circle, Send, ThumbsUp, ThumbsDown, Clock3, AlertCircle, Paperclip, CalendarClock, Undo2, RotateCcw } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useLang } from '../lib/i18n';

// Short explainer shown under a not-yet-done "what's next" tracking step —
// the step label alone ("Remaining Payment Pending", "Ready to Dispatch")
// doesn't say what the customer should actually expect.
const TIMELINE_CAPTIONS = {
  remaining_payment_pending: 'Pay the remaining amount any time before the dispatch date — your order won\'t be dispatched until it\'s fully paid.',
  ready_to_dispatch: 'You\'ll be notified once your order is dispatched.',
};

const statusColors = {
  'Delivered': { bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]' },
  'Processing': { bg: 'bg-primary-tint', text: 'text-primary' },
  'Pending': { bg: 'bg-amber-50', text: 'text-amber-700' },
  'Dispatched': { bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]' },
  'Cancelled': { bg: 'bg-slate-100', text: 'text-slate-600' }
};

// Status badge colors specifically for a Quotation record (distinct from order-level
// status/paymentStatus) — deliberately explicit text + color per Q8, never a bare amount.
const QUOTATION_STATUS_STYLE = {
  Provided: { bg: 'bg-amber-50', text: 'text-amber-700', label: 'Quotation Provided' },
  Accepted: { bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]', label: 'Quotation Accepted' },
  Rejected: { bg: 'bg-red-50', text: 'text-red-600', label: 'Quotation Rejected' },
  Expired: { bg: 'bg-slate-100', text: 'text-slate-600', label: 'Quotation Expired' },
  Superseded: { bg: 'bg-slate-100', text: 'text-slate-500', label: 'Superseded' },
  Draft: { bg: 'bg-blue-50', text: 'text-blue-700', label: 'Draft' }
};

// ── Quotation panel for a single custom item ────────────────────────────────
function QuotationPanel({ item, order, isAdmin, isOwner, onChanged }) {
  const { t, tf } = useLang();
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
      // Staff come back to an unsent draft: put its values back in the form.
      const draft = data.find(q => q.status === 'Draft');
      if (draft) { setAmount(String(draft.quotedAmount)); setNote(draft.adminNote || ''); }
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
  const submitQuote = (draft) => {
    const amt = Number(amount);
    if (!amt || amt <= 0) { setError('Enter an amount greater than ₹0.'); return; }
    runAction(async () => {
      await apiFetch(`/orders/${order.id}/items/${item.id}/quotations`, {
        method: 'POST', body: JSON.stringify({ quotedAmount: amt, adminNote: note || undefined, draft })
      });
      // A saved draft stays in the form (loadHistory refills it); a sent quotation clears it.
      if (!draft) { setAmount(''); setNote(''); }
    });
  };
  const handleQuote = (e) => {
    e.preventDefault();
    submitQuote(false);
  };

  if (loading) return <p className="text-xs text-slate-400 font-medium">{t('Loading quotation…')}</p>;

  const isLocked = item.price !== null; // accepted — never requotable (decision B)

  return (
    <div className="mt-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
      {isLocked ? (
        <div className="flex items-center gap-2 text-sm">
          <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
          <span className="font-bold text-slate-900">
            {t('Quotation Accepted')} — ₹{item.price.toLocaleString('en-IN')} {t('per unit')}
          </span>
        </div>
      ) : active && !isExpired ? (
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${QUOTATION_STATUS_STYLE.Provided.bg} ${QUOTATION_STATUS_STYLE.Provided.text}`}>
              🟡 {t(QUOTATION_STATUS_STYLE.Provided.label)}
            </span>
            <span className="text-[11px] text-slate-500 font-semibold">v{active.version}</span>
          </div>
          <p className="text-lg font-black text-slate-900 mb-1">₹{active.quotedAmount.toLocaleString('en-IN')} <span className="text-xs font-semibold text-slate-500">{t('/ unit')}</span></p>
          {active.adminNote && <p className="text-xs text-slate-600 mb-1">{active.adminNote}</p>}
          <p className="text-xs text-slate-400 font-medium mb-3">
            {t('Quoted on')} {formatIST(active.createdAt)}
            {' · '}{t('Expires')} {formatIST(active.expiresAt)}
          </p>
          {isOwner && !isAdmin && (
            <div className="flex gap-2">
              <Button size="sm" disabled={busy} onClick={handleAccept} className="flex-1 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs h-9 rounded-lg">
                <ThumbsUp className="w-3.5 h-3.5 mr-1.5" /> {t('Accept')}
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={handleReject} className="flex-1 border-red-200 text-red-600 hover:bg-red-50 font-bold text-xs h-9 rounded-lg">
                <ThumbsDown className="w-3.5 h-3.5 mr-1.5" /> {t('Reject')}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2 text-sm">
          <Clock3 className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="font-semibold text-amber-700">
            {latest?.status === 'Rejected'
              ? (t('Quotation rejected — awaiting a revised quotation.'))
              : (isExpired || latest?.status === 'Expired')
              ? (t('Quotation expired — awaiting a new quotation.'))
              : (t('Pending Quotation — awaiting admin pricing.'))}
          </span>
        </div>
      )}

      {/* Version history, always visible for transparency */}
      {history && history.length > 0 && (
        <details className="mt-2">
          <summary className="text-[11px] text-slate-400 font-semibold cursor-pointer select-none">
            {`Quotation history (${history.length})`}
          </summary>
          <div className="mt-1.5 flex flex-col gap-1">
            {history.map(q => {
              const s = QUOTATION_STATUS_STYLE[q.status] || QUOTATION_STATUS_STYLE.Provided;
              return (
                <div key={q.id} className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">v{q.version} · ₹{q.quotedAmount.toLocaleString('en-IN')}</span>
                  <span className={`${s.bg} ${s.text} px-1.5 py-0.5 rounded font-bold text-[10px] uppercase`}>{t(s.label)}</span>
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
            {active && !isExpired ? (t('Revise Quotation (Admin)')) : (t('Provide Quotation (Admin)'))}
          </p>
          <div className="flex gap-2">
            <input type="number" min="1" step="1" value={amount} onChange={e => setAmount(e.target.value)}
              placeholder={t('Amount per unit (₹)')}
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary" />
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => submitQuote(true)} className="font-bold text-xs h-auto px-4 rounded-lg">
              {t('Save draft')}
            </Button>
            <Button type="submit" size="sm" disabled={busy} className="bg-primary hover:bg-primary-hover text-white font-bold text-xs h-auto px-4 rounded-lg">
              <Send className="w-3.5 h-3.5 mr-1.5" /> {t('Send')}
            </Button>
          </div>
          <input type="text" value={note} onChange={e => setNote(e.target.value)}
            placeholder={t('Note to customer (optional)')}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary" />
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
  const { t, tf } = useLang();
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToCart } = useCart();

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

  // Customer self-cancellation (issue #98) — only offered when the owner has set a window
  const [cancelWindowHours, setCancelWindowHours] = useState(null);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  useEffect(() => {
    loadPublicSettings().then((s) => setCancelWindowHours(s?.cancellation?.windowHours ?? null));
  }, []);

  // Edit before payment (issue #117)
  const [editing, setEditing] = useState(false);
  const [editQty, setEditQty] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  // Reorder state
  const [reordering, setReordering] = useState(false);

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

  if (loading) return <div className="p-12 text-center text-slate-500">{t('Loading order...')}</div>;
  if (!order) return <div className="p-12 text-center text-slate-500">{t('Order not found')}</div>;

  const sc = statusColors[order.status] || statusColors['Pending'];
  const isAdmin = user?.role === 'admin';
  const isOwner = order.userId === user?.id;

  // Only ever re-adds real catalogue products (type 'product'), never a
  // 'custom' item — those had no fixed product to begin with, they were
  // priced through the quotation flow, and re-adding a stale quotation
  // wouldn't mean anything. Re-fetches each product fresh rather than
  // trusting the order's own price/image snapshot, which is a point-in-time
  // record and may no longer match what's actually for sale.
  const reorderableItems = (order.items || []).filter(i => i.type === 'product' && i.productId);

  const handleReorder = async () => {
    setReordering(true);
    try {
      const results = await Promise.allSettled(
        reorderableItems.map(item => apiFetch(`/products/${item.productId}`))
      );
      let added = 0;
      let unavailable = 0;
      let outOfStock = 0;
      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        const orderQty = reorderableItems[i].qty;
        if (result.status !== 'fulfilled') { unavailable += 1; continue; }
        const product = result.value;
        if (!product.inStock) { outOfStock += 1; continue; }
        // eslint-disable-next-line no-await-in-loop
        await addToCart({
          id: product.id, type: 'catalog',
          nameEn: product.nameEn, nameHi: product.nameHi,
          price: product.price, unitEn: product.unitEn, unitHi: product.unitHi,
          image: product.image, qty: orderQty
        });
        added += 1;
      }
      const skippedParts = [];
      if (unavailable) skippedParts.push(`${unavailable} no longer available`);
      if (outOfStock) skippedParts.push(`${outOfStock} out of stock`);
      const skippedMsg = skippedParts.length ? ` ${skippedParts.join(', ')}, skipped.` : '';
      if (added > 0) {
        alert(`${added} item${added === 1 ? '' : 's'} added to your cart.${skippedMsg}`);
        navigate('/cart');
      } else {
        alert(`Couldn't reorder — every item from this order is unavailable.${skippedMsg}`);
      }
    } finally {
      setReordering(false);
    }
  };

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

  const startEdit = () => {
    setEditQty(Object.fromEntries((order.items || []).filter(i => i.type === 'product').map(i => [i.id, String(i.qty)])));
    setEditError('');
    setEditing(true);
  };

  const saveEdit = async () => {
    const changes = (order.items || [])
      .filter(i => i.type === 'product' && Number(editQty[i.id]) !== i.qty)
      .map(i => ({ orderItemId: i.id, qty: Number(editQty[i.id]) }));
    if (changes.length === 0) { setEditing(false); return; }
    setSavingEdit(true);
    setEditError('');
    try {
      await apiFetch(`/orders/${order.id}/edit`, { method: 'PUT', body: JSON.stringify({ items: changes }) });
      await loadOrder();
      setEditing(false);
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  // The server decides; this only decides whether to offer the button.
  const canEdit = isOwner && order.status === 'Pending' && order.paymentStatus === 'Payment Due' && !order.razorpayOrderId
    && (order.items || []).some(i => i.type === 'product');

  const handleCancelOrder = async () => {
    setConfirmCancelOpen(false);
    setCancelling(true);
    setCancelError('');
    try {
      await apiFetch(`/orders/${order.id}/cancel`, { method: 'POST', body: JSON.stringify({}) });
      await loadOrder();
    } catch (err) {
      setCancelError(err.message);
    } finally {
      setCancelling(false);
    }
  };

  // The server enforces the window; this only decides whether to show the button.
  const canCancel = isOwner && cancelWindowHours !== null
    && ['Pending', 'Processing'].includes(order.status)
    && (Date.now() - new Date(order.createdAt).getTime()) / 3600000 <= cancelWindowHours;

  return (
    <div className="animate-in fade-in max-w-3xl mx-auto pb-20">
      {/* Header */}
      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 mb-1">{order.id}</h1>
          <p className="text-sm font-semibold text-slate-500 m-0">
            {t('Placed on')} {formatIST(order.createdAt)}
          </p>
        </div>
        <span className={`${sc.bg} ${sc.text} px-3 py-1.5 rounded-lg font-bold text-xs uppercase tracking-wider`}>
          {t(order.status)}
        </span>
      </div>

      {/* Tracking Timeline */}
      <Card className="p-5 md:p-6 mb-4">
        <h3 className="text-lg font-bold text-slate-900 mb-5 pb-3 border-b border-slate-100">{t('Order Tracking')}</h3>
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
                  {t(step.label)}
                </p>
                {step.date && <p className="text-xs text-slate-400 font-medium m-0">{formatIST(step.date)}</p>}
                {!step.done && TIMELINE_CAPTIONS[step.status] && (
                  <p className="text-xs text-slate-400 font-medium m-0 mt-0.5 max-w-xs">
                    {t(TIMELINE_CAPTIONS[step.status])}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Delivery Info */}
      <Card className="p-5 mb-4">
        <h3 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100">{t('Delivery Details')}</h3>
        <div className="flex flex-col gap-4">
          <div className="flex gap-3 items-start">
            <div className="bg-slate-50 p-2 rounded-lg">
              <Calendar className="w-5 h-5 text-slate-500" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 mb-1">{t('Dispatch Date')}</p>
              <p className="font-bold text-slate-900 text-sm m-0">{order.deliveryDate ? formatDateDMY(order.deliveryDate) : (t('Not specified'))}</p>
              {order.orderType === 'later' && (
                <p className="text-xs text-slate-400 font-medium m-0 mt-1">
                  {t('The date we dispatch your order, not necessarily your delivery date.')}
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
                  {`Reschedules used: ${order.rescheduleCount ?? 0} of 2`}
                </p>
                {(order.rescheduleCount ?? 0) < 2 && !showRescheduleForm && (
                  <Button variant="link" onClick={() => setShowRescheduleForm(true)} className="text-xs font-bold text-primary p-0 h-auto">
                    <CalendarClock className="w-3.5 h-3.5 mr-1 inline" /> {t('Reschedule')}
                  </Button>
                )}
              </div>
              {showRescheduleForm && (
                <form onSubmit={handleReschedule} className="flex gap-2 mt-3">
                  <input type="date" required min={new Date(Date.now() + 86400000).toISOString().slice(0, 10)}
                    value={rescheduleDate} onChange={e => setRescheduleDate(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary" />
                  <Button type="submit" size="sm" disabled={rescheduling} className="bg-primary hover:bg-primary-hover text-white font-bold text-xs h-auto px-4 rounded-lg">
                    {rescheduling ? (t('Saving…')) : (t('Confirm'))}
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => { setShowRescheduleForm(false); setRescheduleError(''); }} className="text-xs h-auto px-3 rounded-lg">
                    {t('Cancel')}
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
                  <p className="text-xs font-semibold text-slate-500 m-0">{t('GST:')} <span className="font-bold text-slate-900">{order.gstNumber}</span></p>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Items */}
      <Card className="p-5 mb-4">
        <h3 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100">{t('Product Details')}</h3>
        <div className="flex flex-col gap-3">
          {order.items.map((item, idx) => (
            <div key={idx} className={idx !== order.items.length - 1 ? 'pb-3 border-b border-dashed border-slate-200' : ''}>
              <div className="flex justify-between">
                <div>
                  <p className="font-bold text-slate-900 text-sm mb-1">{tf(item, 'name')}</p>
                  <p className="text-xs font-semibold text-slate-500 m-0">{item.catName && `${item.catName} • ${item.subcatName} • `}{t('Qty:')} {item.qty}</p>
                  {item.type === 'custom' && item.attachmentUrl && (
                    <a
                      href={item.attachmentUrl}
                      onClick={(e) => { e.preventDefault(); openAttachment(item.attachmentUrl); }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline mt-1 cursor-pointer"
                    >
                      <Paperclip className="w-3 h-3" /> {t('View attachment')}
                    </a>
                  )}
                </div>
                <p className="font-bold text-slate-900 m-0 whitespace-nowrap">
                  {item.price !== null ? `₹${(item.price * item.qty).toLocaleString('en-IN')}` : (t('Pending Quotation'))}
                </p>
              </div>
              {item.type === 'custom' && (isOwner || isAdmin) && (
                <QuotationPanel item={item} order={order} isAdmin={isAdmin} isOwner={isOwner} onChanged={loadOrder} />
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Payment Summary */}
      <Card className="p-5 mb-6">
        <h3 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100">{t('Payment Summary')}</h3>
        {order.paymentStatus === 'Pending Quotation' ? (
          <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3">
            <span className="shrink-0">🟠</span>
            <p className="m-0 text-sm font-semibold text-amber-700 leading-relaxed">
              {t("Pending Quotation — our team is preparing your pricing. No payment is due yet.")}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {order.charges?.discountPercent > 0 && (
              <div className="flex justify-between text-sm text-[#16A34A]">
                <span className="font-medium">{`Includes repeat-customer discount (${order.charges.discountPercent}%)`}</span>
              </div>
            )}
            {order.charges?.freight > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-slate-500 font-medium">{t('Includes freight')}</span>
                <span className="font-semibold text-slate-700">₹{order.charges.freight.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between text-sm">
              <span className="text-slate-500 font-medium">{t('Order Total')}</span>
              <span className="font-bold text-slate-900">₹{order.total.toLocaleString('en-IN')}</span>
            </div>
            {order.advance > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-slate-500 font-medium">{t('Advance Payment')}</span>
                <span className="font-bold text-[#16A34A]">- ₹{order.advance.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="border-t border-dashed border-slate-200 pt-3 mt-1 flex justify-between items-center">
              <span className="font-bold text-slate-900">{t('Balance Due')}</span>
              <span className="font-black text-xl text-primary-hover">₹{(order.total - order.advance).toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between items-center mt-2">
              <span className="text-xs font-semibold text-slate-500">{t('Payment Method')}</span>
              <span className="text-xs font-bold text-slate-700 bg-slate-50 px-2 py-1 rounded">{t(order.paymentMethod)}</span>
            </div>
            {order.hasPendingQuotationItems && (
              <div className="text-xs text-amber-700 font-semibold bg-amber-50 p-2 rounded-md border border-amber-200 mt-1">
                🟠 {`${order.pendingQuotationItemsCount} item(s) pending quotation — not yet included in this total.`}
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
          <Card variant="elevated" className="border-primary-soft p-5 mb-6">
            <h3 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100">
              {isScheduled && order.advance > 0
                ? (t('Pay Remaining Amount'))
                : (t('Complete Payment'))}
            </h3>
            {payError && (
              <div className="flex items-center gap-1.5 text-red-600 text-xs mb-3 font-semibold">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {payError}
              </div>
            )}
            <Button onClick={handlePay} disabled={paying} className="w-full h-12 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold rounded-xl">
              {paying
                ? (t('Processing…'))
                : isScheduled && order.advance > 0
                ? t('Pay Remaining ₹{amount}', { amount: remaining.toLocaleString('en-IN') })
                : t('Pay ₹{amount} Now', { amount: remaining.toLocaleString('en-IN') })}
            </Button>
          </Card>
        );
      })()}

      {/* Admin refund — case-by-case, admin decides; only ever available on a
          cancelled order that actually took a captured payment. */}
      {isAdmin && order.status === 'Cancelled' && order.advance > 0 && order.paymentStatus !== 'Refunded' && (
        <Card className="p-5 mb-6">
          <h3 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100">{t('Admin: Refund')}</h3>
          <p className="text-sm text-slate-600 mb-4">
            {`₹${order.advance.toLocaleString('en-IN')} was paid on this cancelled order. Refunds are issued case-by-case.`}
          </p>
          {refundError && (
            <div className="flex items-center gap-1.5 text-red-600 text-xs mb-3 font-semibold">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {refundError}
            </div>
          )}
          <Button onClick={() => setConfirmRefundOpen(true)} disabled={refunding} variant="outline" className="w-full h-12 border-red-200 text-red-600 hover:bg-red-50 font-bold rounded-xl">
            <Undo2 className="w-4 h-4 mr-2" /> {refunding ? (t('Processing…')) : (`Issue Refund — ₹${order.advance.toLocaleString('en-IN')}`)}
          </Button>
          <ConfirmDialog
            open={confirmRefundOpen}
            title={t('Issue refund?')}
            message={`This will refund ₹${order.advance.toLocaleString('en-IN')} to the customer via Razorpay. This cannot be undone.`}
            confirmLabel={t('Refund')}
            cancelLabel={t('Cancel')}
            onConfirm={handleRefund}
            onCancel={() => setConfirmRefundOpen(false)}
          />
        </Card>
      )}

      {canEdit && (
        <div className="mb-3">
          {!editing ? (
            <Button variant="outline" onClick={startEdit} className="w-full h-12 font-bold rounded-xl border-slate-300 text-slate-700">
              {t('Edit order')}
            </Button>
          ) : (
            <Card className="p-4">
              <h3 className="text-base font-bold text-slate-900 mt-0 mb-3">{t('Edit quantities')}</h3>
              <p className="text-xs text-slate-500 mt-0 mb-3">{t('Set a quantity to 0 to remove an item. You can only edit before you pay.')}</p>
              {order.items.filter(i => i.type === 'product').map(i => (
                <div key={i.id} className="flex items-center justify-between gap-3 mb-2">
                  <span className="text-sm text-slate-800">{tf(i, 'name')}</span>
                  <input
                    type="number" min="0" step="1"
                    aria-label={`Quantity of ${tf(i, 'name')}`}
                    value={editQty[i.id] ?? ''}
                    onChange={(e) => setEditQty(q => ({ ...q, [i.id]: e.target.value }))}
                    className="w-24 text-sm border border-slate-300 rounded-lg px-2 py-1.5 text-right"
                  />
                </div>
              ))}
              {editError && (
                <div className="flex items-center gap-1.5 text-red-600 text-xs mb-2 font-semibold">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {editError}
                </div>
              )}
              <div className="flex gap-2 mt-3">
                <Button onClick={saveEdit} disabled={savingEdit} className="flex-1">{savingEdit ? t('Saving…') : t('Save changes')}</Button>
                <Button variant="outline" onClick={() => setEditing(false)} disabled={savingEdit} className="flex-1">{t('Cancel')}</Button>
              </div>
            </Card>
          )}
        </div>
      )}

      {canCancel && (
        <div className="mb-3">
          {cancelError && (
            <div className="flex items-center gap-1.5 text-red-600 text-xs mb-2 font-semibold">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {cancelError}
            </div>
          )}
          <Button onClick={() => setConfirmCancelOpen(true)} disabled={cancelling} variant="outline" className="w-full h-12 border-red-200 text-red-600 hover:bg-red-50 font-bold rounded-xl">
            {cancelling ? t('Cancelling…') : t('Cancel order')}
          </Button>
          <ConfirmDialog
            open={confirmCancelOpen}
            title={t('Cancel this order?')}
            message={order.advance > 0
              ? 'Your order will be cancelled. Any payment already made will be refunded by our team after review.'
              : 'Your order will be cancelled. This cannot be undone.'}
            confirmLabel={t('Cancel order')}
            cancelLabel={t('Keep order')}
            onConfirm={handleCancelOrder}
            onCancel={() => setConfirmCancelOpen(false)}
          />
        </div>
      )}

      {isOwner && reorderableItems.length > 0 && (
        <Button
          variant="outline"
          disabled={reordering}
          onClick={handleReorder}
          className="w-full h-14 text-base font-bold bg-white hover:bg-slate-50 border-slate-300 text-slate-700 rounded-xl shadow-xs mb-3"
        >
          <RotateCcw className="w-5 h-5 mr-2" /> {reordering ? (t('Adding to cart…')) : (t('Reorder'))}
        </Button>
      )}

      {(isAdmin || isOwner) && <OrderSupportThread orderId={order.id} />}

      <div className="flex flex-col md:flex-row gap-3">
        <Button className="flex-1 h-14 text-base font-bold bg-primary hover:bg-primary-hover text-white rounded-xl shadow-md" onClick={() => navigate(`/invoice/${order.id}`)}>
          <Receipt className="w-5 h-5 mr-2" /> {t('View Invoice')}
        </Button>
        <Button variant="outline" onClick={() => navigate('/help')} className="flex-1 h-14 text-base font-bold bg-white hover:bg-slate-50 border-slate-300 text-slate-700 rounded-xl shadow-xs">
          <PhoneCall className="w-5 h-5 mr-2" /> {t('Contact Support')}
        </Button>
      </div>
    </div>
  );
}
