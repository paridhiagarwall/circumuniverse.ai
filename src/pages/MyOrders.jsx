import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { apiFetch } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { Package, ChevronRight, CheckCircle2 } from 'lucide-react';
import EmptyState from '../components/ui/EmptyState';
import Card from '../components/ui/Card';

const statusConfig = {
  'Processing': { bg: 'bg-[#EFF6FF]', text: 'text-[#0B5ED7]' },
  'Dispatched': { bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]' },
  'Delivered': { bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]' },
  'Pending': { bg: 'bg-amber-50', text: 'text-amber-700' },
  'Cancelled': { bg: 'bg-slate-100', text: 'text-slate-600' }
};

export default function MyOrders() {
  const { lang, t } = useLang();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [needsQuotationOnly, setNeedsQuotationOnly] = useState(false);
  const [businessOnly, setBusinessOnly] = useState(false);
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth');
      return;
    }
    
    if (authLoading || !user) return; // Wait for auth to resolve
    
    async function loadOrders() {
      try {
        const data = await apiFetch('/orders');
        setOrders(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadOrders();
  }, [user, authLoading, navigate]);

  if (loading) return <div className="text-center py-12 text-slate-500">Loading orders...</div>;

  const needsQuotationCount = orders.filter(o => o.hasPendingQuotationItems).length;
  // A requirement/suggestion order (every item type:'custom', nothing from the
  // catalogue) already has its own list at Profile > My Submitted Requirements —
  // showing it here too is redundant. Admins still need it here to find and
  // quote it, so this only hides it from the submitting customer's own view.
  const isPureSuggestionOrder = (order) => (order.items || []).length > 0 && order.items.every(i => i.type === 'custom');
  const businessCount = orders.filter(o => o.gstNumber).length;
  const baseOrders = isAdmin ? orders : orders.filter(o => !isPureSuggestionOrder(o));
  const visibleOrders = baseOrders
    .filter(o => !(isAdmin && needsQuotationOnly) || o.hasPendingQuotationItems)
    .filter(o => !(isAdmin && businessOnly) || o.gstNumber);

  return (
    <div className="animate-in fade-in max-w-3xl mx-auto pb-16">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 m-0">{isAdmin ? (lang === 'en' ? 'All Orders' : 'सभी ऑर्डर') : t('orders')}</h1>
        <span className="text-slate-500 font-semibold text-sm">
          {visibleOrders.length} {lang === 'en' ? 'orders' : 'ऑर्डर'}
        </span>
      </div>

      {isAdmin && (
        <div className="flex gap-2 mb-6">
          <button onClick={() => { setNeedsQuotationOnly(false); setBusinessOnly(false); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${!needsQuotationOnly && !businessOnly ? 'bg-[#0B5ED7] border-[#0B5ED7] text-white' : 'bg-white border-slate-200 text-slate-600'}`}>
            {lang === 'en' ? 'All' : 'सभी'}
          </button>
          <button onClick={() => setNeedsQuotationOnly(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1.5 ${needsQuotationOnly ? 'bg-amber-500 border-amber-500 text-white' : 'bg-white border-slate-200 text-amber-700'}`}>
            🟠 {lang === 'en' ? 'Needs Quotation' : 'कोटेशन चाहिए'} ({needsQuotationCount})
          </button>
          <button onClick={() => setBusinessOnly(o => !o)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1.5 ${businessOnly ? 'bg-[#7c3aed] border-[#7c3aed] text-white' : 'bg-white border-slate-200 text-[#7c3aed]'}`}>
            🏢 {lang === 'en' ? 'Business' : 'बिज़नेस'} ({businessCount})
          </button>
        </div>
      )}

      {visibleOrders.length === 0 ? (
        <EmptyState
          className="min-h-[50vh] bg-white border border-slate-200 rounded-xl shadow-sm"
          icon={Package} titleAs="h2"
          title={lang === 'en' ? 'No Orders Yet' : 'अभी कोई ऑर्डर नहीं'}
          subtitle={lang === 'en' ? 'Your past orders will appear here.' : 'आपके पिछले ऑर्डर यहाँ दिखेंगे।'}
        />
      ) : (
        <div className="flex flex-col gap-4">
          {visibleOrders.map(order => {
            const cfg = statusConfig[order.status] || statusConfig['Pending'];
            const allDone = order.timeline.every(t => t.done);

            return (
              <Card
                variant="subtle"
                key={order.id}
                onClick={() => navigate(`/order/${order.id}`)}
                className="overflow-hidden cursor-pointer transition-all hover:shadow-md hover:border-[#0B5ED7] group"
              >
                <div className="p-4 md:p-5 flex justify-between items-start">
                  <div className="flex gap-4 items-start">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${cfg.bg}`}>
                      {allDone ? <CheckCircle2 className={`w-6 h-6 ${cfg.text}`} /> : <Package className={`w-6 h-6 ${cfg.text}`} />}
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 mb-1">{order.id}</h3>
                      <p className="text-sm font-semibold text-slate-500 mb-2">
                        {order.items.length} {lang === 'en' ? 'item(s)' : 'आइटम'} &bull; {order.paymentStatus === 'Pending Quotation'
                          ? (lang === 'en' ? 'Pricing pending' : 'कीमत पेंडिंग')
                          : `₹${order.total.toLocaleString('en-IN')}`}
                      </p>
                      <div className="flex gap-2 items-center flex-wrap">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${cfg.bg} ${cfg.text}`}>
                          {lang === 'en' ? order.status : order.statusHi}
                        </span>
                        <span className="text-xs font-semibold text-slate-500 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                          {order.orderType === 'now' ? '⚡' : '🕐'}
                          {lang === 'en' ? (order.orderType === 'now' ? ' Immediate' : ' Scheduled') : (order.orderType === 'now' ? ' तत्काल' : ' शेड्यूल्ड')}
                        </span>
                        {order.gstNumber && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded uppercase tracking-wider bg-[#F5F3FF] text-[#7c3aed]">
                            🏢 {lang === 'en' ? 'Business' : 'बिज़नेस'}
                          </span>
                        )}
                        {order.paymentStatus === 'Pending Quotation' && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded uppercase tracking-wider bg-amber-50 text-amber-700">
                            🟠 {lang === 'en' ? 'Pending Quotation' : 'कोटेशन पेंडिंग'}
                          </span>
                        )}
                        {order.paymentStatus !== 'Pending Quotation' && order.hasPendingQuotationItems && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded uppercase tracking-wider bg-amber-50 text-amber-700">
                            🟠 {order.pendingQuotationItemsCount} {lang === 'en' ? 'pending quote' : 'कोटेशन पेंडिंग'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-[#0B5ED7] transition-colors shrink-0 mt-1" />
                </div>

                {/* Mini Progress Bar */}
                <div className="px-4 md:px-5 pb-4 md:pb-5">
                  <div className="flex items-center">
                    {order.timeline.map((step, idx) => (
                      <div key={idx} className="flex items-center flex-1">
                        <div className={`w-2.5 h-2.5 rounded-full shrink-0 z-10 ${step.done ? 'bg-[#16A34A] shadow-[0_0_0_3px_#F0FDF4]' : 'bg-slate-200'}`} />
                        {idx < order.timeline.length - 1 && (
                          <div className={`flex-1 h-1 -mx-1 ${order.timeline[idx + 1].done ? 'bg-[#16A34A]' : 'bg-slate-200'}`} />
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between mt-2">
                    {order.timeline.map((step, idx) => (
                      <span key={idx} className={`text-[10px] md:text-xs flex-1 ${step.done ? 'text-slate-900 font-bold' : 'text-slate-400 font-medium'} ${idx === 0 ? 'text-left' : idx === order.timeline.length - 1 ? 'text-right' : 'text-center'}`}>
                        {lang === 'en' ? step.label : step.labelHi}
                      </span>
                    ))}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
