import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useLang } from '../lib/i18n';
import Card from '../components/ui/Card';
import { Button } from '../components/ui/Button';

// First screen for a business account: it has an identity but no workspace yet.
export default function WorkspaceNew() {
  const { t } = useLang();
  const navigate = useNavigate();
  const { adoptToken } = useAuth();
  const [templates, setTemplates] = useState([]);
  const [name, setName] = useState('');
  const [industryTemplate, setIndustryTemplate] = useState('general');
  const [gstin, setGstin] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/workspaces/templates').then(setTemplates).catch(() => setTemplates([]));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const data = await apiFetch('/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name, industryTemplate, gstin, address }),
      });
      await adoptToken(data.token);
      navigate('/admin');
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const field = 'w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent outline-hidden';

  return (
    <div className="max-w-lg mx-auto">
      <Card variant="panel" className="p-6">
        <h1 className="text-xl font-bold text-slate-900 mt-0 mb-1">{t('Set up your business')}</h1>
        <p className="text-sm text-slate-500 mt-0 mb-5">{t('Create your workspace. You start with a free trial.')}</p>
        {error && <div role="alert" className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor="ws-name" className="block text-sm font-medium text-gray-700 mb-1">{t('Business name')}</label>
            <input id="ws-name" required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={field} />
          </div>
          <div>
            <label htmlFor="ws-industry" className="block text-sm font-medium text-gray-700 mb-1">{t('Type of business')}</label>
            <select id="ws-industry" value={industryTemplate} onChange={(e) => setIndustryTemplate(e.target.value)} className={field}>
              {templates.length === 0 && <option value="general">General</option>}
              {templates.map((tpl) => <option key={tpl.key} value={tpl.key}>{tpl.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ws-gstin" className="block text-sm font-medium text-gray-700 mb-1">{t('GST number (optional)')}</label>
            <input id="ws-gstin" maxLength={15} value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} className={field} />
          </div>
          <div>
            <label htmlFor="ws-address" className="block text-sm font-medium text-gray-700 mb-1">{t('Business address (optional)')}</label>
            <textarea id="ws-address" rows={3} maxLength={400} value={address} onChange={(e) => setAddress(e.target.value)} className={field} />
          </div>
          <Button type="submit" disabled={saving} className="w-full">{saving ? t('Creating...') : t('Create workspace')}</Button>
        </form>
      </Card>
    </div>
  );
}
