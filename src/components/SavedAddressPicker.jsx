import { useState, useEffect } from 'react';
import { apiFetch } from '../lib/api';
import { useLang } from '../lib/i18n';

// Issue #112: checkout took one inline address every time; no address book.
// Self-contained so Checkout only needs `formData` in and `onApply` out.
export default function SavedAddressPicker({ formData, onApply }) {
  const { t } = useLang();
  const [addresses, setAddresses] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch('/addresses').then(setAddresses).catch(() => setAddresses([]));
  }, []);

  const describe = (a) => `${a.label || a.name} — ${a.address.slice(0, 40)}, ${a.city} ${a.pincode}`;

  const pick = (id) => {
    setSelectedId(id);
    setMessage('');
    const a = addresses.find((x) => x.id === id);
    if (a) {
      onApply({ name: a.name, mobile: a.mobile, country: a.country, stateCode: a.stateCode || '', city: a.city, pincode: a.pincode, address: a.address });
    }
  };

  const saveCurrent = async () => {
    setSaving(true);
    setMessage('');
    try {
      const { name, mobile, country, stateCode, city, pincode, address } = formData;
      const created = await apiFetch('/addresses', {
        method: 'POST',
        body: JSON.stringify({ label: city, name, mobile, country, stateCode, city, pincode, address })
      });
      setAddresses((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setMessage('Address saved.');
    } catch (err) {
      setMessage(err.message || 'Could not save this address.');
    } finally {
      setSaving(false);
    }
  };

  const removeSelected = async () => {
    try {
      await apiFetch(`/addresses/${selectedId}`, { method: 'DELETE' });
      setAddresses((prev) => prev.filter((a) => a.id !== selectedId));
      setSelectedId('');
      setMessage('Address removed.');
    } catch (err) {
      setMessage(err.message || 'Could not remove this address.');
    }
  };

  return (
    <div className="mb-5">
      {addresses.length > 0 && (
        <select
          value={selectedId}
          onChange={(e) => pick(e.target.value)}
          aria-label={t('Saved addresses')}
          className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2.5 mb-2 bg-white"
        >
          <option value="">{t('Use a saved address...')}</option>
          {addresses.map((a) => <option key={a.id} value={a.id}>{describe(a)}</option>)}
        </select>
      )}
      <div className="flex gap-3 flex-wrap items-center text-xs">
        <button type="button" onClick={saveCurrent} disabled={saving} className="font-bold text-primary disabled:opacity-50">
          {saving ? t('Saving...') : t('Save this address for next time')}
        </button>
        {selectedId && (
          <button type="button" onClick={removeSelected} className="font-semibold text-slate-500">{t('Remove selected')}</button>
        )}
        {message && <span className="text-slate-500">{message}</span>}
      </div>
    </div>
  );
}
