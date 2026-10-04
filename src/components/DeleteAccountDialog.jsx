import { useState } from 'react';
import { apiFetch } from '../lib/api';
import { useLang } from '../lib/i18n';

// Self-service account deletion (issue #96), shown only when the owner has set
// a retention period. Personal data is erased; order and invoice records are
// kept for that many years because tax rules require it.
export default function DeleteAccountDialog({ open, years, onClose, onDeleted }) {
  const { t } = useLang();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!open) return null;

  const close = () => { setPassword(''); setError(''); onClose(); };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiFetch('/account/delete', { method: 'POST', body: JSON.stringify({ password }) });
      onDeleted();
    } catch (err) {
      setError(err.message || 'Could not delete your account.');
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-100 flex items-center justify-center p-4" role="alertdialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40" onClick={close} aria-hidden="true" />
      <form onSubmit={submit} className="relative bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
        <h2 className="text-lg font-bold text-slate-900 mb-2">{t('Delete your account?')}</h2>
        <p className="text-sm text-slate-600 mb-3">
          {t('This permanently removes your profile, saved addresses, cart, wishlist and reviews, and signs you out everywhere. It cannot be undone.')}
        </p>
        <p className="text-sm text-slate-600 mb-4">
          {t('Your past orders and GST invoices are kept for')} {years} {t('year')}{years === 1 ? '' : 's'} {t('as the law requires, without your name or contact details on your account.')}
        </p>
        <label htmlFor="delete-account-password" className="text-xs font-semibold text-slate-600 block mb-1">{t('Enter your password to confirm')}</label>
        <input
          id="delete-account-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full text-sm border border-slate-200 rounded-lg px-3 py-2 mb-3"
        />
        {error && <p className="text-red-600 text-sm mt-0 mb-3" role="alert">{error}</p>}
        <div className="flex gap-3 justify-end">
          <button type="button" onClick={close} className="px-4 py-2 rounded-lg text-sm font-semibold border border-slate-200 text-slate-700">{t('Cancel')}</button>
          <button type="submit" disabled={busy || !password} className="px-4 py-2 rounded-lg text-sm font-bold bg-red-600 text-white disabled:opacity-50">
            {busy ? t('Deleting…') : t('Delete my account')}
          </button>
        </div>
      </form>
    </div>
  );
}
