import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, SlidersHorizontal } from 'lucide-react';
import { apiFetch } from '../lib/api';
import Card from '../components/ui/Card';
import SectionHeader from '../components/ui/SectionHeader';
import { Button } from '../components/ui/Button';
import StorefrontBrandCard from '../components/StorefrontBrandCard';

// Business rules the owner decides. Everything defaults to "does nothing";
// the form is generated from the server's schema so a new setting needs no
// UI work.
function SettingForm({ settingKey, schema, initial }) {
  const [form, setForm] = useState(initial);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true); setStatus('');
    try {
      await apiFetch(`/admin/settings/${settingKey}`, { method: 'PUT', body: JSON.stringify(form) });
      setStatus('Saved.');
    } catch (err) {
      setStatus(err.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card variant="panel" className="p-5 mb-4">
      <h3 className="font-bold text-slate-900 mt-0 mb-4">{schema.label}</h3>
      {Object.entries(schema.fields).map(([name, f]) => (
        <div key={name} className="mb-3">
          <label className="text-xs font-semibold text-slate-600 block mb-1" htmlFor={`${settingKey}-${name}`}>{f.label}</label>
          {f.type === 'bool' ? (
            <input id={`${settingKey}-${name}`} type="checkbox" checked={!!form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.checked })} />
          ) : f.type === 'textarea' ? (
            <textarea id={`${settingKey}-${name}`} rows={5} value={form[name] ?? ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })}
              className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2" />
          ) : (
            <input id={`${settingKey}-${name}`} type={f.type === 'number' ? 'number' : f.type === 'secret' ? 'password' : 'text'} value={form[name] ?? ''}
              onChange={(e) => setForm({ ...form, [name]: f.type === 'number' ? (e.target.value === '' ? null : e.target.value) : e.target.value })}
              className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2" />
          )}
        </div>
      ))}
      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
        {status && <span className="text-xs text-slate-500">{status}</span>}
      </div>
    </Card>
  );
}

export default function AdminSettings() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/admin/settings').then(setData).catch((err) => setError(err.message || 'Failed to load.'));
  }, []);

  return (
    <div className="py-6 max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/admin')} className="text-slate-500 hover:text-slate-700 shrink-0">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <SectionHeader icon={SlidersHorizontal} iconBgClass="bg-primary-tint-strong" iconColorClass="text-primary" title={'Business Settings'} />
      </div>
      {error && <p className="text-red-600 text-sm mb-4">{error}</p>}
      {!data && !error && <p className="text-slate-500 text-center py-12">Loading...</p>}
      {data && Object.entries(data.schema).map(([key, schema]) => (
        <SettingForm key={key} settingKey={key} schema={schema} initial={data.values[key]} />
      ))}
      {data && <StorefrontBrandCard />}
    </div>
  );
}
