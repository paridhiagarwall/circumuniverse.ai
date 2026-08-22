import { useParams, useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { apiFetch } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/Button';
import { Receipt, PhoneCall, Calendar, CheckCircle2, Circle } from 'lucide-react';
import { useState, useEffect } from 'react';

const statusColors = {
  'Delivered': { bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]' },
  'Processing': { bg: 'bg-[#EFF6FF]', text: 'text-[#0B5ED7]' },
  'Pending': { bg: 'bg-amber-50', text: 'text-amber-700' },
  'Dispatched': { bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]' },
  'Cancelled': { bg: 'bg-slate-100', text: 'text-slate-600' }
};

export default function OrderDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lang, t } = useLang();
  const { user } = useAuth();
  
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);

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
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadOrder();
  }, [id, user, navigate]);

  if (loading) return <div className="p-12 text-center text-slate-500">Loading order...</div>;
  if (!order) return <div className="p-12 text-center text-slate-500">Order not found</div>;

  const sc = statusColors[order.status] || statusColors['Pending'];

  return (
    <div className="animate-in fade-in max-w-3xl mx-auto pb-20">
      {/* Header */}
      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 mb-1">{order.id}</h1>
          <p className="text-sm font-semibold text-slate-500 m-0">
            {lang === 'en' ? 'Placed on' : 'दिनांक'} {new Date(order.createdAt).toLocaleDateString()}
          </p>
        </div>
        <span className={`${sc.bg} ${sc.text} px-3 py-1.5 rounded-lg font-bold text-xs uppercase tracking-wider`}>
          {lang === 'en' ? order.status : order.statusHi}
        </span>
      </div>

      {/* Tracking Timeline */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 mb-4 shadow-sm">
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
                {step.date && <p className="text-xs text-slate-400 font-medium m-0">{step.date}</p>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Delivery Info */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100">{lang === 'en' ? 'Delivery Details' : 'डिलीवरी विवरण'}</h3>
        <div className="flex flex-col gap-4">
          <div className="flex gap-3 items-start">
            <div className="bg-slate-50 p-2 rounded-lg">
              <Calendar className="w-5 h-5 text-slate-500" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 mb-1">{lang === 'en' ? 'Delivery Date' : 'डिलीवरी तारीख'}</p>
              <p className="font-bold text-slate-900 text-sm m-0">{order.deliveryDate || 'Not specified'}</p>
            </div>
          </div>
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
      </div>

      {/* Items */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100">{t('productDetails')}</h3>
        <div className="flex flex-col gap-3">
          {order.items.map((item, idx) => (
            <div key={idx} className={`flex justify-between ${idx !== order.items.length - 1 ? 'pb-3 border-b border-dashed border-slate-200' : ''}`}>
              <div>
                <p className="font-bold text-slate-900 text-sm mb-1">{lang === 'en' ? item.nameEn : item.nameHi}</p>
                <p className="text-xs font-semibold text-slate-500 m-0">{item.catName} &bull; {item.subcatName} &bull; Qty: {item.qty}</p>
              </div>
              <p className="font-bold text-slate-900 m-0 whitespace-nowrap">
                ₹{(item.price * item.qty).toLocaleString('en-IN')}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Payment Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-6 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100">{lang === 'en' ? 'Payment Summary' : 'भुगतान सारांश'}</h3>
        {order.paymentStatus === 'Pending Quotation' ? (
          <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3">
            <span className="shrink-0">🟠</span>
            <p className="m-0 text-sm font-semibold text-amber-700 leading-relaxed">
              {lang === 'en'
                ? "Pending Quotation — our team is preparing your pricing. No payment is due yet."
                : 'कोटेशन लंबित — हमारी टीम कीमत तैयार कर रही है। अभी कोई भुगतान देय नहीं है।'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <div className="flex justify-between text-sm">
              <span className="text-slate-500 font-medium">{lang === 'en' ? 'Order Total' : 'कुल राशि'}</span>
              <span className="font-bold text-slate-900">₹{order.total.toLocaleString('en-IN')}</span>
            </div>
            {order.advance > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-slate-500 font-medium">{t('advancePayment')}</span>
                <span className="font-bold text-[#16A34A]">- ₹{order.advance.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="border-t border-dashed border-slate-200 pt-3 mt-1 flex justify-between items-center">
              <span className="font-bold text-slate-900">{lang === 'en' ? 'Balance Due' : 'शेष राशि'}</span>
              <span className="font-black text-xl text-[#083B8A]">₹{(order.total - order.advance).toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between items-center mt-2">
              <span className="text-xs font-semibold text-slate-500">{lang === 'en' ? 'Payment Method' : 'भुगतान विधि'}</span>
              <span className="text-xs font-bold text-slate-700 bg-slate-50 px-2 py-1 rounded">{order.paymentMethod}</span>
            </div>
            {order.hasPendingQuotationItems && (
              <div className="text-xs text-amber-700 font-semibold bg-amber-50 p-2 rounded-md border border-amber-200 mt-1">
                🟠 {lang === 'en'
                  ? `${order.pendingQuotationItemsCount} item(s) pending quotation — not yet included in this total.`
                  : `${order.pendingQuotationItemsCount} आइटम कोटेशन के लंबित — अभी इस कुल राशि में शामिल नहीं हैं।`}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col md:flex-row gap-3">
        <Button className="flex-1 h-14 text-base font-bold bg-[#0B5ED7] hover:bg-[#083B8A] text-white rounded-xl shadow-md" onClick={() => navigate(`/invoice/${order.id}`)}>
          <Receipt className="w-5 h-5 mr-2" /> {t('invoice')}
        </Button>
        <Button variant="outline" className="flex-1 h-14 text-base font-bold bg-white hover:bg-slate-50 border-slate-300 text-slate-700 rounded-xl shadow-sm">
          <PhoneCall className="w-5 h-5 mr-2" /> {t('contactSupport')}
        </Button>
      </div>
    </div>
  );
}
