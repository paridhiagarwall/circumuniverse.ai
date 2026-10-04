import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { Package, ChevronRight, CheckCircle2, Square, CheckSquare, Download } from 'lucide-react';
import { formatIST, getISTDateString } from '../lib/dateFormat';
import EmptyState from '../components/ui/EmptyState';
import Card from '../components/ui/Card';
import { useLang } from '../lib/i18n';

const statusConfig = {
  'Processing': { bg: 'bg-primary-tint', text: 'text-primary' },
  'Dispatched': { bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]' },
  'Delivered': { bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]' },
  'Pending': { bg: 'bg-amber-50', text: 'text-amber-700' },
  'Cancelled': { bg: 'bg-slate-100', text: 'text-slate-600' }
};

export default function MyOrders() {
  const { t } = useLang();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [needsQuotationOnly, setNeedsQuotationOnly] = useState(false);
  const [businessOnly, setBusinessOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkStatus, setBulkStatus] = useState('Processing');
  const [bulkApplying, setBulkApplying] = useState(false);
  const [bulkMessage, setBulkMessage] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const isAdmin = user?.role === 'admin';

  // Admin-only server-side filters (issue #83); a customer's list is never filtered.
  const ordersUrl = (() => {
    if (!isAdmin) return '/orders';
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const qs = params.toString();
    return qs ? `/orders?${qs}` : '/orders';
  })();

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth');
      return;
    }
    
    if (authLoading || !user) return; // Wait for auth to resolve
    
    async function loadOrders() {
      try {
        const data = await apiFetch(ordersUrl);
        setOrders(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadOrders();
  }, [user, authLoading, navigate, ordersUrl]);

  // Exports exactly what the admin is looking at (current search/date/quick
  // filters). xlsx is loaded on click so it stays out of this page's chunk.
  const exportOrders = async () => {
    const XLSX = await import('xlsx');
    const rows = visibleOrders.map(o => ({
      'Order ID': o.id,
      Date: formatIST(o.createdAt),
      Customer: o.user?.name || '',
      Phone: o.user?.phone || '',
      Status: o.status,
      'Payment status': o.paymentStatus,
      Type: o.orderType === 'now' ? 'Immediate' : 'Scheduled',
      Items: (o.items || []).length,
      Total: o.total,
      Paid: o.advance || 0,
      GSTIN: o.gstNumber || ''
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 38 }, { wch: 22 }, { wch: 22 }, { wch: 14 }, { wch: 12 }, { wch: 16 }, { wch: 11 }, { wch: 7 }, { wch: 10 }, { wch: 10 }, { wch: 18 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Orders');
    XLSX.writeFile(wb, `orders-${getISTDateString()}.xlsx`);
  };

  const toggleSelect = (id, e) => {
    e.stopPropagation();
    setBulkMessage('');
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const applyBulkStatus = async () => {
    setBulkApplying(true);
    setBulkMessage('');
    try {
      const result = await apiFetch('/orders/bulk/status', {
        method: 'PUT',
        body: JSON.stringify({ orderIds: Array.from(selectedIds), status: bulkStatus })
      });
      setBulkMessage(result.failed > 0
        ? `Updated ${result.updated}, ${result.failed} failed (${result.results.filter(r => !r.ok).map(r => r.message).join('; ')})`
        : `Updated ${result.updated} order(s) to ${bulkStatus}.`);
      const data = await apiFetch(ordersUrl);
      setOrders(data);
      setSelectedIds(new Set());
    } catch (err) {
      setBulkMessage(err.message || 'Bulk update failed.');
    } finally {
      setBulkApplying(false);
    }
  };

  if (loading) return <div className="text-center py-12 text-slate-500">{t('Loading orders...')}</div>;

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
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 m-0">{isAdmin ? t('All Orders') : t('My Orders')}</h1>
        <div className="flex items-center gap-3">
          {isAdmin && visibleOrders.length > 0 && (
            <button onClick={exportOrders} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 text-slate-700 hover:border-primary">
              <Download className="w-4 h-4" /> {t('Export to Excel')}
            </button>
          )}
          <span className="text-slate-500 font-semibold text-sm">
            {visibleOrders.length} {t('orders')}
          </span>
        </div>
      </div>

      {isAdmin && (
        <div className="flex gap-2 mb-6">
          <button onClick={() => { setNeedsQuotationOnly(false); setBusinessOnly(false); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${!needsQuotationOnly && !businessOnly ? 'bg-primary border-primary text-white' : 'bg-white border-slate-200 text-slate-600'}`}>
            {t('All')}
          </button>
          <button onClick={() => setNeedsQuotationOnly(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1.5 ${needsQuotationOnly ? 'bg-amber-500 border-amber-500 text-white' : 'bg-white border-slate-200 text-amber-700'}`}>
            🟠 {t('Needs Quotation')} ({needsQuotationCount})
          </button>
          <button onClick={() => setBusinessOnly(o => !o)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1.5 ${businessOnly ? 'bg-[#7c3aed] border-[#7c3aed] text-white' : 'bg-white border-slate-200 text-[#7c3aed]'}`}>
            🏢 {t('Business')} ({businessCount})
          </button>
        </div>
      )}

      {isAdmin && (
        <div className="flex gap-2 mb-4 flex-wrap items-center">
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t('Search order id, customer name, email, phone')}
            aria-label={t('Search orders')}
            className="flex-1 min-w-[220px] text-sm border border-slate-200 rounded-lg px-3 py-2"
          />
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t('From date')} className="text-sm border border-slate-200 rounded-lg px-2 py-2" />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label={t('To date')} className="text-sm border border-slate-200 rounded-lg px-2 py-2" />
        </div>
      )}

      {isAdmin && (selectedIds.size > 0 || bulkMessage) && (
        <Card variant="panel" className="p-3 mb-4 flex items-center gap-3 flex-wrap">
          {selectedIds.size > 0 && (
            <>
              <span className="text-sm font-semibold text-slate-700">{selectedIds.size} {t('selected')}</span>
              <select
                value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value)}
                className="text-sm border border-slate-200 rounded-lg px-2 py-1.5"
              >
                <option value="Processing">{t('Processing')}</option>
                <option value="Dispatched">{t('Dispatched')}</option>
                <option value="Delivered">{t('Delivered')}</option>
                <option value="Cancelled">{t('Cancelled')}</option>
              </select>
              <button
                onClick={applyBulkStatus}
                disabled={bulkApplying}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-primary text-white disabled:opacity-50"
              >
                {bulkApplying ? t('Applying...') : t('Apply')}
              </button>
              <button
                onClick={() => { setSelectedIds(new Set()); setBulkMessage(''); }}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-500"
              >
                {t('Clear')}
              </button>
            </>
          )}
          {bulkMessage && <span className="text-xs text-slate-500 basis-full">{bulkMessage}</span>}
        </Card>
      )}

      {visibleOrders.length === 0 ? (
        <EmptyState
          className="min-h-[50vh] bg-white border border-slate-200 rounded-xl shadow-xs"
          icon={Package} titleAs="h2"
          title={t('No Orders Yet')}
          subtitle={t('Your past orders will appear here.')}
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
                className="overflow-hidden cursor-pointer transition-all hover:shadow-md hover:border-primary group"
              >
                <div className="p-4 md:p-5 flex justify-between items-start">
                  <div className="flex gap-4 items-start">
                    {isAdmin && (
                      <button
                        onClick={(e) => toggleSelect(order.id, e)}
                        className="shrink-0 text-slate-300 hover:text-primary transition-colors mt-1"
                        aria-label={selectedIds.has(order.id) ? 'Deselect order' : 'Select order'}
                      >
                        {selectedIds.has(order.id)
                          ? <CheckSquare className="w-5 h-5 text-primary" />
                          : <Square className="w-5 h-5" />}
                      </button>
                    )}
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${cfg.bg}`}>
                      {allDone ? <CheckCircle2 className={`w-6 h-6 ${cfg.text}`} /> : <Package className={`w-6 h-6 ${cfg.text}`} />}
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 mb-1">{order.id}</h3>
                      <p className="text-sm font-semibold text-slate-500 mb-2">
                        {order.items.length} {t('item(s)')} &bull; {order.paymentStatus === 'Pending Quotation'
                          ? (t('Pricing pending'))
                          : `₹${order.total.toLocaleString('en-IN')}`}
                      </p>
                      <div className="flex gap-2 items-center flex-wrap">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${cfg.bg} ${cfg.text}`}>
                          {t(order.status)}
                        </span>
                        <span className="text-xs font-semibold text-slate-500 bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                          {order.orderType === 'now' ? '⚡' : '🕐'}
                          {order.orderType === 'now' ? t(' Immediate') : t(' Scheduled')}
                        </span>
                        {order.gstNumber && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded uppercase tracking-wider bg-[#F5F3FF] text-[#7c3aed]">
                            🏢 {t('Business')}
                          </span>
                        )}
                        {order.paymentStatus === 'Pending Quotation' && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded uppercase tracking-wider bg-amber-50 text-amber-700">
                            🟠 {t('Pending Quotation')}
                          </span>
                        )}
                        {order.paymentStatus !== 'Pending Quotation' && order.hasPendingQuotationItems && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded uppercase tracking-wider bg-amber-50 text-amber-700">
                            🟠 {order.pendingQuotationItemsCount} {t('pending quote')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-primary transition-colors shrink-0 mt-1" />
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
                        {t(step.label)}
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
