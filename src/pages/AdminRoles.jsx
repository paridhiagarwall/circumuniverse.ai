import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { Button } from '../components/ui/Button';

// Custom roles: a name plus the things people in that role may do. Everyone with
// a custom role can open the admin area; nobody can give a permission they lack.
export default function AdminRoles() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(null); // { id|null, name, permissions:Set }
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    apiFetch('/admin/roles').then(setData).catch((err) => setError(err.message || 'Failed to load.'));
  }, []);
  useEffect(load, [load]);

  const run = async (fn) => {
    setError('');
    try { await fn(); setEditing(null); load(); } catch (err) { setError(err.message || 'Could not save.'); }
  };

  const save = (e) => {
    e.preventDefault();
    const body = JSON.stringify({ name: editing.name, permissions: [...editing.permissions] });
    run(() => apiFetch(editing.id ? `/admin/roles/${editing.id}` : '/admin/roles', { method: editing.id ? 'PUT' : 'POST', body }));
  };

  const toggle = (perm) => {
    const next = new Set(editing.permissions);
    if (next.has(perm)) next.delete(perm); else next.add(perm);
    setEditing({ ...editing, permissions: next });
  };

  // admin.access is always included by the server, so it is not a choice.
  const choices = (data?.permissions || []).filter((p) => p !== 'admin.access');
  const groups = choices.reduce((acc, p) => { const g = p.split('.')[0]; (acc[g] ||= []).push(p); return acc; }, {});

  return (
    <div className="py-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/admin')} className="text-slate-500 hover:text-slate-700 shrink-0"><ArrowLeft className="h-5 w-5" /></button>
        <SectionHeader icon={ShieldCheck} iconBgClass="bg-primary-tint-strong" iconColorClass="text-primary" title={'Custom Roles'} />
      </div>
      <p className="text-sm text-slate-500 mt-0 mb-4">Make your own roles from the list of permissions, then give them to people on the User Roles page.</p>
      {error && <p role="alert" className="text-red-600 text-sm mb-4">{error}</p>}

      {!editing && <div className="mb-4"><Button onClick={() => setEditing({ id: null, name: '', permissions: new Set() })}>New role</Button></div>}

      {editing && (
        <Card variant="panel" className="p-5 mb-4">
          <form onSubmit={save}>
            <label htmlFor="role-name" className="text-xs font-semibold text-slate-600 block mb-1">Role name</label>
            <input id="role-name" required minLength={2} maxLength={40} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 mb-4" />
            <p className="text-xs font-semibold text-slate-600 mb-2">What this role can do</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 mb-4">
              {Object.entries(groups).map(([group, perms]) => (
                <fieldset key={group} className="border-0 p-0 m-0">
                  <legend className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">{group}</legend>
                  {perms.map((p) => (
                    <label key={p} className="flex items-center gap-2 text-sm text-slate-700 py-0.5">
                      <input type="checkbox" checked={editing.permissions.has(p)} onChange={() => toggle(p)} />
                      {p.split('.').slice(1).join(' ').replace('_', ' ') || p}
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
            <div className="flex gap-2">
              <Button type="submit">{editing.id ? 'Save role' : 'Create role'}</Button>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            </div>
          </form>
        </Card>
      )}

      {data && data.roles.length === 0 && !editing && <EmptyState icon={ShieldCheck} size="sm" title={'No custom roles yet'} subtitle={'Create one to give someone only the access they need.'} />}
      {data && data.roles.length > 0 && (
        <Card variant="panel" className="divide-y divide-slate-100">
          {data.roles.map((r) => (
            <div key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold text-sm text-slate-900 m-0">{r.name}</p>
                <p className="text-xs text-slate-500 mt-1 m-0">{r.members} {r.members === 1 ? 'person' : 'people'} · {r.permissions.length - 1} permission{r.permissions.length - 1 === 1 ? '' : 's'}</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditing({ id: r.id, name: r.name, permissions: new Set(r.permissions) })}>Edit</Button>
                <Button size="sm" variant="outline" onClick={() => setDeleteTarget(r)}>Delete</Button>
              </div>
            </div>
          ))}
        </Card>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        title={'Delete role?'}
        message={`Delete "${deleteTarget?.name}"? A role that people still have cannot be deleted.`}
        confirmLabel={'Delete'}
        cancelLabel={'Cancel'}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => { const r = deleteTarget; setDeleteTarget(null); run(() => apiFetch(`/admin/roles/${r.id}`, { method: 'DELETE' })); }}
      />
    </div>
  );
}
