import { useState, useCallback, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Users, Search } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatIST } from '../lib/dateFormat';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';
import EmptyState from '../components/ui/EmptyState';
import Input from '../components/ui/Input';

// Issue #93/#166: no single screen showed one customer's full profile + order
// history + lifetime value — an admin had to filter the shared order list
// manually per customer. This searches customers, then shows that profile.
export default function AdminCustomers() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState('');
  const debounceRef = useRef(null);
  const [groups, setGroups] = useState([]);
  const [groupError, setGroupError] = useState('');

  useEffect(() => {
    apiFetch('/admin/customer-groups').then((d) => setGroups(d.groups)).catch(() => setGroups([]));
  }, []);

  const changeGroup = async (groupId) => {
    setGroupError('');
    try {
      await apiFetch(`/admin/customers/${detail.customer.id}/profile`, { method: 'PUT', body: JSON.stringify({ groupId: groupId || null }) });
      setDetail({ ...detail, profile: { ...detail.profile, groupId: groupId || null } });
    } catch (err) {
      setGroupError(err.message || 'Could not change the group.');
    }
  };

  const runSearch = useCallback(async (value) => {
    if (value.trim().length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    setError('');
    try {
      const data = await apiFetch(`/admin/customers?search=${encodeURIComponent(value.trim())}`);
      setResults(data.customers || []);
    } catch (err) {
      setError(err.message || 'Search failed.');
    } finally {
      setSearching(false);
    }
  }, []);

  const onSearchChange = (e) => {
    const value = e.target.value;
    setSearch(value);
    setDetail(null);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runSearch(value), 300);
  };

  const openCustomer = async (id) => {
    setLoadingDetail(true);
    setError('');
    try {
      const data = await apiFetch(`/admin/customers/${id}`);
      setDetail(data);
    } catch (err) {
      setError(err.message || 'Failed to load customer.');
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <div className="py-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/admin')} className="text-slate-500 hover:text-slate-700 shrink-0">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <SectionHeader
          icon={Users}
          iconBgClass="bg-primary-tint-strong"
          iconColorClass="text-primary"
          title={'Customers'}
        />
      </div>

      <Input
        id="customer-search"
        label="Search by name, email, phone, or company"
        value={search}
        onChange={onSearchChange}
        placeholder="Start typing (min 2 characters)..."
      />

      {error && <p className="text-red-600 text-sm mb-4">{error}</p>}

      {!detail && (
        searching ? (
          <p className="text-slate-500 text-center py-8">Searching...</p>
        ) : search.trim().length >= 2 && results.length === 0 ? (
          <EmptyState icon={Search} size="sm" title={'No customers found'} subtitle={'Try a different name, email, or phone number.'} />
        ) : results.length > 0 ? (
          <Card variant="panel" className="divide-y divide-slate-100">
            {results.map((c) => (
              <button
                key={c.id}
                onClick={() => openCustomer(c.id)}
                className="w-full text-left p-4 hover:bg-slate-50 transition-colors"
              >
                <p className="font-bold text-sm text-slate-900 m-0">{c.name}</p>
                <p className="text-xs text-slate-500 mt-1 m-0">{c.email} · {c.phone}{c.companyName ? ` · ${c.companyName}` : ''}</p>
              </button>
            ))}
          </Card>
        ) : null
      )}

      {loadingDetail && <p className="text-slate-500 text-center py-8">Loading customer...</p>}

      {detail && !loadingDetail && (
        <div>
          <button onClick={() => setDetail(null)} className="text-sm text-primary font-semibold mb-4">&larr; Back to results</button>

          <Card variant="panel" className="p-5 mb-4">
            <h3 className="font-bold text-slate-900 mb-2">{detail.customer.name}</h3>
            <p className="text-sm text-slate-500 m-0">{detail.customer.email}</p>
            <p className="text-sm text-slate-500 m-0">{detail.customer.phone}</p>
            {detail.customer.companyName && <p className="text-sm text-slate-500 m-0">{detail.customer.companyName}</p>}
            {groups.length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-100">
                <label htmlFor="cust-group" className="text-xs text-slate-400 block mb-1">Customer group</label>
                <select id="cust-group" value={detail.profile?.groupId || ''} onChange={(e) => changeGroup(e.target.value)}
                  className="text-sm border border-slate-200 rounded-lg px-3 py-2">
                  <option value="">No group (normal prices)</option>
                  {groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.discountPercent}% off)</option>)}
                </select>
                {groupError && <p role="alert" className="text-red-600 text-xs mt-1 mb-0">{groupError}</p>}
              </div>
            )}
            <div className="flex gap-6 mt-4 pt-4 border-t border-slate-100">
              <div>
                <p className="text-xs text-slate-400 m-0">Orders</p>
                <p className="font-bold text-slate-900 m-0">{detail.orderCount}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400 m-0">Lifetime value</p>
                <p className="font-bold text-slate-900 m-0">₹{detail.lifetimeValue.toLocaleString('en-IN')}</p>
              </div>
            </div>
          </Card>

          {detail.orders.length === 0 ? (
            <EmptyState icon={Users} size="sm" title={'No orders yet'} subtitle={'This customer has not placed an order.'} />
          ) : (
            <Card variant="panel" className="divide-y divide-slate-100">
              {detail.orders.map((o) => (
                <div key={o.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-900 m-0">{o.status}</p>
                    <p className="text-xs text-slate-500 mt-1 m-0">{formatIST(o.createdAt)} · {o.paymentStatus}</p>
                  </div>
                  <span className="text-sm font-semibold text-slate-900 shrink-0">₹{o.total.toLocaleString('en-IN')}</span>
                </div>
              ))}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
