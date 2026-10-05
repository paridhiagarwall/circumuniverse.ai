import { useState, useEffect, useCallback } from 'react';
import { Navigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../lib/i18n';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';

// Console for the people who run the platform. The server enforces access
// (PLATFORM_ADMIN_EMAILS); this page only hides itself from everyone else.
export default function PlatformAdmin() {
  const { t } = useLang();
  const { user, loading: authLoading } = useAuth();
  const [summary, setSummary] = useState(null);
  const [plans, setPlans] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (status) qs.set('status', status);
      const [s, p, list] = await Promise.all([
        apiFetch('/platform/summary'),
        apiFetch('/platform/plans'),
        apiFetch(`/platform/tenants?${qs}`),
      ]);
      setSummary(s);
      setPlans(p);
      setTenants(list.tenants);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    if (user?.platformAdmin) load();
  }, [user, load]);

  if (authLoading) return null;
  if (!user?.platformAdmin) return <Navigate to="/" replace />;

  const act = async (fn) => {
    try {
      await fn();
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const changePlan = (id, planKey) => act(() => apiFetch(`/platform/tenants/${id}/subscription`, { method: 'PUT', body: JSON.stringify({ planKey }) }));
  const setTenantStatus = (id, next) => {
    let reason = '';
    if (next === 'suspended') {
      reason = window.prompt(t('Reason for suspending this workspace:')) || '';
      if (reason.trim().length < 3) return;
    }
    act(() => apiFetch(`/platform/tenants/${id}/status`, { method: 'PUT', body: JSON.stringify({ status: next, reason }) }));
  };

  const cards = summary ? [
    [t('Workspaces'), Object.values(summary.tenants).reduce((a, b) => a + b, 0)],
    [t('Users'), summary.totals.users],
    [t('Orders'), summary.totals.orders],
    [t('Products'), summary.totals.products],
  ] : [];

  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900 mt-0 mb-4">{t('Platform')}</h1>
      {error && <div role="alert" className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        {cards.map(([label, value]) => (
          <Card key={label} variant="panel" className="p-4">
            <div className="text-xs font-semibold text-slate-500">{label}</div>
            <div className="text-2xl font-extrabold text-slate-900">{value}</div>
          </Card>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 mb-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('Search workspaces')}
          aria-label={t('Search workspaces')}
          className="flex-1 min-w-48 text-sm border border-slate-200 rounded-lg px-3 py-2"
        />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('Status')} className="text-sm border border-slate-200 rounded-lg px-3 py-2">
          <option value="">{t('All statuses')}</option>
          {['trial', 'active', 'suspended', 'closed'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      {loading ? null : tenants.length === 0 ? (
        <EmptyState title={t('No workspaces found')} />
      ) : (
        <div className="space-y-3">
          {tenants.map((tn) => (
            <Card key={tn.id} variant="panel" className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900">{tn.name}</div>
                  <div className="text-xs text-slate-500">{tn.slug} · {tn.status}{tn.owners[0] ? ` · ${tn.owners[0].email}` : ''}</div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={tn.plan?.key || ''}
                    onChange={(e) => changePlan(tn.id, e.target.value)}
                    aria-label={t('Plan')}
                    className="text-sm border border-slate-200 rounded-lg px-2 py-1.5"
                  >
                    {!tn.plan && <option value="">—</option>}
                    {plans.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
                  </select>
                  {tn.status === 'suspended' ? (
                    <Button variant="outline" onClick={() => setTenantStatus(tn.id, 'active')}>{t('Reactivate')}</Button>
                  ) : (
                    <Button variant="outline" onClick={() => setTenantStatus(tn.id, 'suspended')}>{t('Suspend')}</Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
