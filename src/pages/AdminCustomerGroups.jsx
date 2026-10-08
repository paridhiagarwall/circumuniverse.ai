import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Tags } from 'lucide-react';
import { apiFetch } from '../lib/api';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { Button } from '../components/ui/Button';

// Customer groups: a name and one percentage taken off the normal price for
// everyone in the group. An agreed price for one customer still wins over it.
export default function AdminCustomerGroups() {
  const navigate = useNavigate();
  const [groups, setGroups] = useState(null);
  const [name, setName] = useState('');
  const [percent, setPercent] = useState('');
  const [edits, setEdits] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    apiFetch('/admin/customer-groups').then((d) => setGroups(d.groups)).catch((err) => setError(err.message || 'Failed to load.'));
  }, []);
  useEffect(load, [load]);

  const run = async (fn) => {
    setError('');
    try { await fn(); load(); } catch (err) { setError(err.message || 'Could not save.'); }
  };

  const create = (e) => {
    e.preventDefault();
    run(async () => {
      await apiFetch('/admin/customer-groups', { method: 'POST', body: JSON.stringify({ name, discountPercent: Number(percent || 0) }) });
      setName(''); setPercent('');
    });
  };
  const save = (g) => run(() => apiFetch(`/admin/customer-groups/${g.id}`, { method: 'PUT', body: JSON.stringify({ discountPercent: Number(edits[g.id]) }) }).then(() => setEdits((x) => ({ ...x, [g.id]: undefined }))));

  const input = 'text-sm border border-slate-200 rounded-lg px-3 py-2';

  return (
    <div className="py-6 max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/admin')} className="text-slate-500 hover:text-slate-700 shrink-0"><ArrowLeft className="h-5 w-5" /></button>
        <SectionHeader icon={Tags} iconBgClass="bg-primary-tint-strong" iconColorClass="text-primary" title={'Customer Groups'} />
      </div>
      <p className="text-sm text-slate-500 mt-0 mb-4">Everyone in a group gets the group's percentage off the normal price. A price agreed with one customer still wins, and quantity breaks apply when they are lower.</p>
      {error && <p role="alert" className="text-red-600 text-sm mb-4">{error}</p>}

      <Card variant="panel" className="p-5 mb-4">
        <form onSubmit={create} className="flex flex-wrap gap-2 items-end">
          <div className="flex-1 min-w-40">
            <label htmlFor="grp-name" className="text-xs font-semibold text-slate-600 block mb-1">Group name</label>
            <input id="grp-name" required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={`${input} w-full`} />
          </div>
          <div className="w-28">
            <label htmlFor="grp-pct" className="text-xs font-semibold text-slate-600 block mb-1">Discount %</label>
            <input id="grp-pct" type="number" min="0" max="50" step="0.5" value={percent} onChange={(e) => setPercent(e.target.value)} className={`${input} w-full`} />
          </div>
          <Button type="submit">Add group</Button>
        </form>
      </Card>

      {groups && groups.length === 0 && <EmptyState icon={Tags} size="sm" title={'No groups yet'} subtitle={'Add one above, then put customers in it from their page.'} />}
      {groups && groups.length > 0 && (
        <Card variant="panel" className="divide-y divide-slate-100">
          {groups.map((g) => (
            <div key={g.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold text-sm text-slate-900 m-0">{g.name}</p>
                <p className="text-xs text-slate-500 mt-1 m-0">{g.customers} customer{g.customers === 1 ? '' : 's'}</p>
              </div>
              <div className="flex items-center gap-2">
                <input type="number" min="0" max="50" step="0.5" aria-label={`Discount for ${g.name}`} value={edits[g.id] ?? g.discountPercent}
                  onChange={(e) => setEdits({ ...edits, [g.id]: e.target.value })} className={`${input} w-20`} />
                <span className="text-sm text-slate-500">%</span>
                {edits[g.id] !== undefined && <Button size="sm" onClick={() => save(g)}>Save</Button>}
                <Button size="sm" variant="outline" onClick={() => setDeleteTarget(g)}>Delete</Button>
              </div>
            </div>
          ))}
        </Card>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title={'Delete group?'}
        message={`Delete "${deleteTarget?.name}"? Its customers go back to normal prices.`}
        confirmLabel={'Delete'}
        cancelLabel={'Cancel'}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => { const g = deleteTarget; setDeleteTarget(null); run(() => apiFetch(`/admin/customer-groups/${g.id}`, { method: 'DELETE' })); }}
      />
    </div>
  );
}
