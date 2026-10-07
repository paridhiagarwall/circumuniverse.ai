import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { setStore, clearStore, applyBrandColor } from '../lib/storefront';
import { useLang } from '../lib/i18n';
import Card from '../components/ui/Card';
import { Button } from '../components/ui/Button';

// Public front door of one business: /t/:slug. It remembers the store for this
// visit, so the catalogue, product pages and search show that store's goods.
export default function Storefront() {
  const { t } = useLang();
  const { slug } = useParams();
  const navigate = useNavigate();
  const [store, setStoreData] = useState(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setStoreData(null);
    setMissing(false);
    apiFetch(`/storefront/${encodeURIComponent(slug)}`)
      .then((data) => {
        if (cancelled) return;
        setStore(data);
        applyBrandColor(data.brand?.primaryColor);
        setStoreData(data);
      })
      .catch(() => {
        if (cancelled) return;
        clearStore();
        setMissing(true);
      });
    return () => { cancelled = true; };
  }, [slug]);

  if (missing) {
    return (
      <div className="max-w-lg mx-auto">
        <Card variant="panel" className="p-6 text-center">
          <h1 className="text-xl font-bold text-slate-900 mt-0 mb-2">{t('Store not found')}</h1>
          <p className="text-sm text-slate-500 mt-0 mb-4">{t('This store does not exist or is not open right now.')}</p>
          <Button onClick={() => navigate('/')}>{t('Go to the main store')}</Button>
        </Card>
      </div>
    );
  }
  if (!store) return null;

  return (
    <div className="max-w-2xl mx-auto text-center py-8">
      {store.brand?.logoUrl && (
        <img src={store.brand.logoUrl} alt="" className="h-20 mx-auto mb-4 object-contain" referrerPolicy="no-referrer" />
      )}
      <h1 className="text-3xl font-extrabold text-slate-900 mt-0 mb-2">{store.name}</h1>
      {store.brand?.tagline && <p className="text-base text-slate-600 mt-0 mb-6">{store.brand.tagline}</p>}
      <Button onClick={() => navigate('/catalogue')}>{t('Browse the catalogue')}</Button>
      <div className="mt-6">
        <button type="button" onClick={() => { clearStore(); navigate('/'); }} className="text-xs text-slate-500 underline bg-transparent border-0 cursor-pointer">
          {t('Back to the main store')}
        </button>
      </div>
    </div>
  );
}
