import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ClipboardList } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatIST } from '../lib/dateFormat';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';
import EmptyState from '../components/ui/EmptyState';

// Read-only view of AdminAuditLog (issue #171: destructive admin actions —
// deleting a category, subcategory or product — had no server-side audit
// trail at all). Nothing here can undo an action; this only answers "who did
// this, and what did it remove."
const ACTION_LABELS = {
  delete_category: 'Deleted category',
  delete_subcategory: 'Deleted subcategory',
  delete_product: 'Deleted product',
  change_user_role: 'Changed user role',
  update_order: 'Updated order',
  update_setting: 'Changed setting',
  set_hsn: 'Set HSN code',
  set_stock: 'Set stock',
  set_price_breaks: 'Set price breaks',
  bulk_import_products: 'Bulk imported products',
  refund_order: 'Refunded order',
  provide_quotation: 'Provided quotation',
};

const summarize = (d) => [
  d?.status && `status ${d.status.from} → ${d.status.to}`,
  d?.paymentStatus && `payment ${d.paymentStatus.from} → ${d.paymentStatus.to}`,
].filter(Boolean).join(', ');

export default function AdminAuditLog() {
  const navigate = useNavigate();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch('/admin/audit-log?pageSize=100');
      setEntries(data.entries || []);
    } catch (err) {
      setError(err.message || 'Failed to load the audit log.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="py-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/admin')} className="text-slate-500 hover:text-slate-700 shrink-0">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <SectionHeader
          icon={ClipboardList}
          iconBgClass="bg-primary-tint-strong"
          iconColorClass="text-primary"
          title={'Audit Log'}
        />
      </div>

      {loading ? (
        <p className="text-slate-500 text-center py-12">Loading...</p>
      ) : error ? (
        <p className="text-red-600 text-center py-12">{error}</p>
      ) : entries.length === 0 ? (
        <EmptyState
          icon={ClipboardList} size="sm"
          title={'Nothing recorded yet'}
          subtitle={'Destructive actions — deleting a category, subcategory, or product — are logged here as they happen.'}
        />
      ) : (
        <Card variant="panel" className="divide-y divide-slate-100">
          {entries.map((entry) => (
            <div key={entry.id} className="p-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-bold text-sm text-slate-900 m-0">
                  {ACTION_LABELS[entry.action] || entry.action}: {entry.action === 'bulk_import_products' ? `${entry.details?.imported ?? 0} product(s)` : (entry.details?.nameEn || entry.details?.email || entry.targetId)}{entry.action === 'update_order' && summarize(entry.details) ? ` (${summarize(entry.details)})` : ''}
                </p>
                <p className="text-xs text-slate-500 mt-1 m-0">
                  {entry.admin?.name || 'Unknown admin'} ({entry.admin?.email || 'unknown'})
                </p>
              </div>
              <span className="text-xs text-slate-400 shrink-0 whitespace-nowrap">{formatIST(entry.createdAt)}</span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
