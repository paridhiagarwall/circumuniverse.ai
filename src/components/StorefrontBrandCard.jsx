import { useState, useEffect } from 'react';
import { apiFetch } from '../lib/api';
import { hasGoodContrast } from '../lib/storefront';
import Card from '../components/ui/Card';
import { Button } from '../components/ui/Button';

// The owner's public storefront (/t/:slug): tagline, colour and logo.
export default function StorefrontBrandCard() {
  const [slug, setSlug] = useState('');
  const [form, setForm] = useState({ tagline: '', primaryColor: '', logoUrl: '' });
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch('/workspaces/current').then(({ workspace }) => {
      setSlug(workspace.slug);
      setForm({ tagline: '', primaryColor: '', logoUrl: '', ...workspace.brand });
    }).catch(() => setStatus('Could not load the storefront.'));
  }, []);

  const save = async () => {
    setSaving(true); setStatus('');
    try {
      await apiFetch('/workspaces/current/brand', { method: 'PUT', body: JSON.stringify(form) });
      setStatus('Saved.');
    } catch (err) {
      setStatus(err.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  const set = (name) => (e) => setForm({ ...form, [name]: e.target.value });
  const input = 'w-full text-sm border border-slate-200 rounded-lg px-3 py-2';
  const lowContrast = form.primaryColor && /^#[0-9a-f]{6}$/i.test(form.primaryColor) && !hasGoodContrast(form.primaryColor);

  return (
    <Card variant="panel" className="p-5 mb-4">
      <h3 className="font-bold text-slate-900 mt-0 mb-1">Storefront</h3>
      {slug && (
        <p className="text-xs text-slate-500 mt-0 mb-4">
          Your public page: <a href={`/t/${slug}`} className="underline">{`${window.location.origin}/t/${slug}`}</a>
        </p>
      )}
      <div className="mb-3">
        <label htmlFor="brand-tagline" className="text-xs font-semibold text-slate-600 block mb-1">Tagline</label>
        <input id="brand-tagline" maxLength={120} value={form.tagline} onChange={set('tagline')} className={input} />
      </div>
      <div className="mb-3">
        <label htmlFor="brand-color" className="text-xs font-semibold text-slate-600 block mb-1">Brand colour (like #7a1f1f)</label>
        <div className="flex items-center gap-2">
          <input id="brand-color" value={form.primaryColor} onChange={set('primaryColor')} placeholder="#7a1f1f" className={input} />
          <input type="color" aria-label="Pick colour" value={/^#[0-9a-f]{6}$/i.test(form.primaryColor) ? form.primaryColor : '#4a6b57'}
            onChange={set('primaryColor')} className="h-9 w-12 shrink-0 p-0 border border-slate-200 rounded" />
        </div>
        {lowContrast && <p className="text-xs text-amber-700 mt-1 mb-0">White text is hard to read on this colour, so it will not be used. Pick a darker one.</p>}
      </div>
      <div className="mb-4">
        <label htmlFor="brand-logo" className="text-xs font-semibold text-slate-600 block mb-1">Logo link (https)</label>
        <input id="brand-logo" value={form.logoUrl} onChange={set('logoUrl')} placeholder="https://..." className={input} />
      </div>
      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
        {status && <span className="text-xs text-slate-500">{status}</span>}
      </div>
    </Card>
  );
}
