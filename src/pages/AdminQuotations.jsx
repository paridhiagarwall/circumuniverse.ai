import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Clock } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatIST } from '../lib/dateFormat';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';
import EmptyState from '../components/ui/EmptyState';

// Issue #85: quotation SLA/aging across all customers.
export default function AdminQuotations() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/admin/quotations/aging').then(setData).catch((err) => setError(err.message || 'Failed to load.'));
  }, []);

  const Row = ({ orderId, title, sub, right, rightClass = 'text-slate-500' }) => (
    <button onClick={() => navigate(`/order/${orderId}`)} className="w-full text-left p-4 flex items-start justify-between gap-4 hover:bg-slate-50">
      <div className="min-w-0">
        <p className="font-bold text-sm text-slate-900 m-0">{title}</p>
        <p className="text-xs text-slate-500 mt-1 m-0">{sub}</p>
      </div>
      <span className={`text-xs font-semibold shrink-0 ${rightClass}`}>{right}</span>
    </button>
  );

  return (
    <div className="py-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/admin')} className="text-slate-500 hover:text-slate-700 shrink-0">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <SectionHeader icon={Clock} iconBgClass="bg-primary-tint-strong" iconColorClass="text-primary" title={'Quotations'} />
      </div>
      {error && <p className="text-red-600 text-sm mb-4">{error}</p>}
      {!data && !error && <p className="text-slate-500 text-center py-12">Loading...</p>}

      {data && (
        <>
          <h3 className="text-sm font-bold text-slate-700 mb-2">Awaiting your quote ({data.awaitingQuote.length})</h3>
          {data.awaitingQuote.length === 0 ? (
            <EmptyState icon={Clock} size="sm" title={'No unquoted items'} subtitle={'Custom requirements waiting for a price appear here.'} />
          ) : (
            <Card variant="panel" className="divide-y divide-slate-100 mb-8">
              {data.awaitingQuote.map((r) => (
                <Row key={r.orderItemId} orderId={r.orderId} title={`${r.item} × ${r.qty}`}
                  sub={`${r.customer || 'Customer'} · ordered ${formatIST(r.orderedAt)}`}
                  right={r.ageDays === 0 ? 'today' : `${r.ageDays}d waiting`}
                  rightClass={r.ageDays >= 2 ? 'text-amber-600' : 'text-slate-500'} />
              ))}
            </Card>
          )}

          <h3 className="text-sm font-bold text-slate-700 mb-2">Quoted, awaiting customer ({data.expiring.length})</h3>
          {data.expiring.length === 0 ? (
            <EmptyState icon={Clock} size="sm" title={'Nothing pending'} subtitle={'Quotations the customer has not answered appear here.'} />
          ) : (
            <Card variant="panel" className="divide-y divide-slate-100">
              {data.expiring.map((r) => (
                <Row key={r.quotationId} orderId={r.orderId} title={`${r.item} — ₹${r.quotedAmount.toLocaleString('en-IN')}`}
                  sub={`${r.customer || 'Customer'} · v${r.version} · expires ${formatIST(r.expiresAt)}`}
                  right={r.lapsed ? 'expired' : `${r.daysLeft}d left`}
                  rightClass={r.lapsed ? 'text-red-600' : r.daysLeft <= 2 ? 'text-amber-600' : 'text-slate-500'} />
              ))}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
