import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, UserCog } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';
import EmptyState from '../components/ui/EmptyState';
import Input from '../components/ui/Input';
import ConfirmDialog from '../components/ui/ConfirmDialog';

// Issue #81: promoting a user to admin was only possible via raw SQL.
export default function AdminUsers() {
  const navigate = useNavigate();
  const { user: me } = useAuth();
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(null);
  const debounceRef = useRef(null);
  const [customRoles, setCustomRoles] = useState([]);

  useEffect(() => {
    apiFetch('/admin/roles').then((d) => setCustomRoles(d.roles || [])).catch(() => setCustomRoles([]));
  }, []);

  // One list for the picker: 'customer', the built-in staff roles, then this workspace's own roles.
  const ROLE_CHOICES = [
    { value: 'customer', label: 'Customer' },
    ...['admin', 'manager', 'sales', 'inventory', 'finance', 'viewer'].map((r) => ({ value: r, label: r.charAt(0).toUpperCase() + r.slice(1) })),
    ...customRoles.map((r) => ({ value: `custom:${r.id}`, label: `${r.name} (custom)` })),
  ];
  const currentValue = (u) => (u.workspaceRole === 'custom' ? `custom:${u.customRoleId}` : (u.workspaceRole || (u.role === 'admin' ? 'admin' : 'customer')));
  const labelOf = (value) => ROLE_CHOICES.find((c) => c.value === value)?.label || value;

  const runSearch = async (value) => {
    if (value.trim().length < 2) { setUsers([]); return; }
    try {
      const data = await apiFetch(`/admin/users?search=${encodeURIComponent(value.trim())}`);
      setUsers(data.users || []);
    } catch (err) {
      setError(err.message || 'Search failed.');
    }
  };

  const onChange = (e) => {
    setSearch(e.target.value);
    setError('');
    clearTimeout(debounceRef.current);
    const value = e.target.value;
    debounceRef.current = setTimeout(() => runSearch(value), 300);
  };

  const confirmChange = async () => {
    const { target, value } = pending;
    setPending(null);
    const isCustom = value.startsWith('custom:');
    const role = isCustom ? 'custom' : value;
    const roleId = isCustom ? value.slice(7) : undefined;
    try {
      const res = await apiFetch(`/admin/users/${target.id}/role`, { method: 'PUT', body: JSON.stringify({ role, roleId }) });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, role: res.role, workspaceRole: res.workspaceRole, customRoleId: roleId || null } : u)));
    } catch (err) {
      setError(err.message || 'Role change failed.');
    }
  };

  return (
    <div className="py-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/admin')} className="text-slate-500 hover:text-slate-700 shrink-0">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <SectionHeader icon={UserCog} iconBgClass="bg-primary-tint-strong" iconColorClass="text-primary" title={'User Roles'} />
      </div>

      <Input id="user-search" label="Search by name, email, or phone" value={search} onChange={onChange} placeholder="Start typing (min 2 characters)..." />
      {error && <p className="text-red-600 text-sm mb-4">{error}</p>}

      {search.trim().length >= 2 && users.length === 0 && !error ? (
        <EmptyState icon={UserCog} size="sm" title={'No users found'} subtitle={'Try a different name, email, or phone number.'} />
      ) : users.length > 0 ? (
        <Card variant="panel" className="divide-y divide-slate-100">
          {users.map((u) => (
            <div key={u.id} className="p-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-bold text-sm text-slate-900 m-0">{u.name} <span className="text-xs font-semibold text-slate-400">({labelOf(currentValue(u))})</span></p>
                <p className="text-xs text-slate-500 mt-1 m-0">{u.email}</p>
              </div>
              {u.id !== me?.id && u.workspaceRole !== 'owner' && (
                <select
                  aria-label={`Role for ${u.name}`}
                  value={currentValue(u)}
                  onChange={(e) => setPending({ target: u, value: e.target.value })}
                  className="text-xs font-semibold border border-slate-200 rounded-lg px-2 py-1.5 bg-white shrink-0 max-w-44"
                >
                  {ROLE_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              )}
            </div>
          ))}
        </Card>
      ) : null}

      <ConfirmDialog
        open={!!pending}
        title={'Change role?'}
        message={pending ? `${pending.target.name} (${pending.target.email}) will become: ${labelOf(pending.value)}. The change applies immediately.` : ''}
        confirmLabel="Confirm"
        destructive={false}
        cancelLabel="Cancel"
        onConfirm={confirmChange}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
