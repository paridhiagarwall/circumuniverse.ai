import { useParams, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useLang } from '../contexts/LangContext';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/api';
import { formatIST, formatDateDMY } from '../lib/dateFormat';
import { ArrowLeft, Printer } from 'lucide-react';

const STATUS_COLORS = {
  'Paid': { bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]' },
  'Partially Paid': { bg: 'bg-[#FFFBEB]', text: 'text-[#D97706]' },
  'Advance Paid': { bg: 'bg-[#FFFBEB]', text: 'text-[#D97706]' },
  'Payment Due': { bg: 'bg-red-50', text: 'text-red-600' },
  'Pending Quotation': { bg: 'bg-amber-50', text: 'text-amber-700' },
  'Refunded': { bg: 'bg-slate-100', text: 'text-slate-600' },
};

// pay_later/advance are historical values only — orders placed before the
// Order Now / Schedule for Later redesign may still carry them, so the
// labels stay for those, they're just no longer reachable for new orders.
const PAYMENT_METHOD_LABELS = {
  pay_now: 'Order Now (Full Payment)',
  scheduled: 'Schedule for Later (Advance Payment)',
  pay_later: 'Pay Later',
  advance: 'Advance Payment',
};

export default function Invoice() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lang } = useLang();
  const { user } = useAuth();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!user) {
      navigate('/auth');
      return;
    }

    async function loadOrder() {
      try {
        const data = await apiFetch(`/orders/${id}`);
        setOrder(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    loadOrder();
  }, [id, user, navigate]);

  if (loading) return <div className="p-12 text-center text-slate-500 font-medium">{lang === 'en' ? 'Loading invoice...' : 'इनवॉइस लोड हो रहा है...'}</div>;
  if (error || !order) return <div className="p-12 text-center text-slate-500 font-medium">{lang === 'en' ? 'Invoice not found' : 'इनवॉइस नहीं मिला'}</div>;

  const paymentCfg = STATUS_COLORS[order.paymentStatus] || STATUS_COLORS['Payment Due'];
  const subtotal = order.total - (order.gstAmount || 0);
  const gstAmount = order.gstAmount || 0;
  const grandTotal = order.total;
  const balanceDue = grandTotal - order.advance;
  const billToAddress = order.shippingAddress;

  return (
    <div className="animate-in fade-in bg-slate-50 print:bg-white min-h-screen pb-16 pt-4 print:pb-0 print:pt-0">

      {/* Top Actions — not part of the printed/PDF output */}
      <div className="flex justify-between items-center max-w-4xl mx-auto px-4 mb-6 print:hidden">
        <button onClick={() => navigate(-1)} className="p-2 -ml-2 text-slate-600 hover:text-slate-900 flex items-center gap-2 font-bold transition-colors">
          <ArrowLeft className="w-5 h-5" /> {lang === 'en' ? 'Back' : 'वापस'}
        </button>
        {/* window.print() opens the browser's own print dialog, which already
            offers "Save as PDF" as a destination — one working control covers
            both print and PDF-save instead of a separate, previously-dead
            Download button with no handler wired to it at all. */}
        <button onClick={() => window.print()} className="bg-[#0B5ED7] hover:bg-[#083B8A] text-white px-5 py-2.5 rounded-xl flex items-center gap-2 font-bold text-sm shadow-sm transition-colors">
          <Printer className="w-4 h-4" /> {lang === 'en' ? 'Print / Save as PDF' : 'प्रिंट / PDF के रूप में सेव करें'}
        </button>
      </div>

      {/* Invoice Card */}
      <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden sm:mx-4 print:max-w-none print:border-0 print:shadow-none print:rounded-none">

        {/* Header */}
        <div className="p-8 md:p-10 border-b border-slate-200 flex flex-col md:flex-row justify-between items-start gap-6">
          <div>
            <h1 className="text-4xl md:text-5xl font-black text-[#0B5ED7] tracking-tighter leading-none m-0">SNE</h1>
            <p className="text-slate-500 mt-2 text-sm font-semibold tracking-wide">B2B Sourcing Platform · India</p>
          </div>
          <div className="text-left md:text-right w-full md:w-auto">
            <p className="text-xs text-slate-400 font-bold tracking-widest uppercase mb-1">Invoice</p>
            <h2 className="text-2xl font-black text-slate-900 mb-2">{order.id}</h2>
            <span className={`${paymentCfg.bg} ${paymentCfg.text} px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider inline-block`}>
              {lang === 'en' ? order.paymentStatus : order.paymentStatusHi}
            </span>
          </div>
        </div>

        {/* Meta Grid */}
        <div className="p-8 md:p-10 grid grid-cols-1 md:grid-cols-3 gap-8 bg-slate-50 border-b border-slate-200">
          <div>
            <p className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-3">Bill To</p>
            <p className="font-bold text-slate-900 mb-1">{billToAddress?.name || order.user?.name || '—'}</p>
            <p className="text-sm text-slate-700 mb-1">{billToAddress?.mobile || order.user?.phone || ''}</p>
            {billToAddress ? (
              <p className="text-sm text-slate-500 m-0">
                {billToAddress.address}, {billToAddress.city}, {billToAddress.stateCode} {billToAddress.pincode}
              </p>
            ) : order.user?.companyName ? (
              <p className="text-sm text-slate-500 m-0">{order.user.companyName}</p>
            ) : null}
          </div>
          <div>
            <p className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-3">Order Info</p>
            <p className="text-sm mb-1.5"><span className="text-slate-500">Date:</span> <strong className="text-slate-900">{formatIST(order.createdAt)}</strong></p>
            <p className="text-sm mb-1.5"><span className="text-slate-500">Delivery:</span> <strong className="text-slate-900">{order.deliveryDate ? formatDateDMY(order.deliveryDate) : (lang === 'en' ? 'Not specified' : 'तय नहीं')}</strong></p>
            <p className="text-sm m-0"><span className="text-slate-500">Method:</span> <strong className="text-slate-900">{PAYMENT_METHOD_LABELS[order.paymentMethod] || order.paymentMethod}</strong></p>
          </div>
          <div>
            <p className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-3">Reference</p>
            <p className="text-sm mb-1.5"><span className="text-slate-500">Type:</span> <strong className="text-slate-900">{order.orderType === 'now' ? '⚡ Immediate' : '🕐 Scheduled'}</strong></p>
            {order.gstNumber && (
              <p className="text-sm m-0"><span className="text-slate-500">GSTIN:</span> <strong className="text-slate-900">{order.gstNumber}</strong></p>
            )}
          </div>
        </div>

        {/* Line Items Table */}
        <div className="p-8 md:p-10 border-b border-slate-200 overflow-x-auto">
          <table className="w-full min-w-[500px] border-collapse">
            <thead>
              <tr className="bg-slate-50">
                <th className="text-left p-3 text-xs font-bold uppercase tracking-wider text-slate-500 rounded-l-lg">Description</th>
                <th className="text-center p-3 text-xs font-bold uppercase tracking-wider text-slate-500">Qty</th>
                <th className="text-right p-3 text-xs font-bold uppercase tracking-wider text-slate-500">Unit ₹</th>
                <th className="text-right p-3 text-xs font-bold uppercase tracking-wider text-slate-500 rounded-r-lg">Total</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item, idx) => (
                <tr key={idx} className="border-b border-dashed border-slate-200 last:border-0">
                  <td className="py-4 px-3">
                    <p className="font-bold text-slate-900 mb-1">{lang === 'en' ? item.nameEn : item.nameHi}</p>
                    {item.catName && <p className="text-xs text-slate-500 m-0">{item.catName} › {item.subcatName}</p>}
                  </td>
                  <td className="py-4 px-3 text-center font-semibold text-slate-700">{item.qty}</td>
                  <td className="py-4 px-3 text-right text-slate-600">₹{(item.price || 0).toLocaleString('en-IN')}</td>
                  <td className="py-4 px-3 text-right font-bold text-slate-900">₹{((item.price || 0) * item.qty).toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="p-8 md:p-10 flex justify-end">
          <div className="w-full md:w-80 flex flex-col gap-3">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500 font-medium">{lang === 'en' ? 'Subtotal' : 'सबटोटल'}</span>
              <span className="font-bold text-slate-900">₹{subtotal.toLocaleString('en-IN')}</span>
            </div>

            {gstAmount > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-slate-500 font-medium">GST @ 18%</span>
                <span className="font-bold text-slate-600">₹{gstAmount.toLocaleString('en-IN')}</span>
              </div>
            )}

            <div className="flex justify-between text-base font-bold border-t border-slate-200 pt-3 mt-1">
              <span className="text-slate-900">{lang === 'en' ? 'Grand Total' : 'ग्रैंड टोटल'}</span>
              <span className="text-slate-900">₹{grandTotal.toLocaleString('en-IN')}</span>
            </div>

            {order.advance > 0 && (
              <div className="flex justify-between text-sm text-[#16A34A]">
                <span className="font-medium">{lang === 'en' ? 'Advance Paid' : 'अग्रिम पेमेंट'}</span>
                <span className="font-bold">- ₹{order.advance.toLocaleString('en-IN')}</span>
              </div>
            )}

            {order.paymentStatus === 'Pending Quotation' ? (
              <div className="flex items-center gap-2 text-sm font-bold bg-amber-50 text-amber-700 border border-amber-200 p-4 rounded-xl mt-2">
                <span>🟠</span>
                <span>{lang === 'en' ? 'Pending Quotation — no amount due yet' : 'कोटेशन पेंडिंग — अभी कोई पेमेंट ड्यू नहीं'}</span>
              </div>
            ) : (
              <div className="flex justify-between text-lg font-black bg-[#111111] text-white p-4 rounded-xl mt-2 shadow-sm">
                <span>{lang === 'en' ? 'Balance Due' : 'बाकी अमाउंट'}</span>
                <span>₹{balanceDue.toLocaleString('en-IN')}</span>
              </div>
            )}

            {order.hasPendingQuotationItems && order.paymentStatus !== 'Pending Quotation' && (
              <div className="text-xs text-amber-700 font-semibold bg-amber-50 p-2 rounded-md border border-amber-200">
                🟠 {lang === 'en'
                  ? `${order.pendingQuotationItemsCount} item(s) above are pending quotation and not yet included in this total.`
                  : `ऊपर के ${order.pendingQuotationItemsCount} आइटम कोटेशन के पेंडिंग हैं और अभी इस टोटल अमाउंट में शामिल नहीं हैं।`}
              </div>
            )}
          </div>
        </div>

        {/* Footer Note */}
        <div className="p-6 md:p-8 bg-slate-50 border-t border-slate-200 text-center">
          <p className="text-xs font-semibold text-slate-500 m-0 leading-relaxed">
            {lang === 'en' ? 'Thank you for your business. For queries contact: support@sne.in | +91 88751 37569' : 'आपके बिज़नेस के लिए धन्यवाद। संपर्क: support@sne.in | +91 88751 37569'}
          </p>
        </div>

      </div>
    </div>
  );
}
