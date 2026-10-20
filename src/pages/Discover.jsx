import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Store } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { setStore, applyBrandColor } from '../lib/storefront';
import { useLang } from '../lib/i18n';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';

const TYPE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'product', label: 'Products' },
  { value: 'service', label: 'Services' },
];

function TypeChip({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-1.5 rounded-full text-sm font-bold border-2 transition-all duration-200 ease-in-out cursor-pointer whitespace-nowrap ${
        active
          ? 'bg-primary border-primary text-white'
          : 'bg-white border-slate-200 text-slate-600 hover:border-primary'
      }`}
    >
      {label}
    </button>
  );
}

// The marketplace front door: search across every open business on the
// platform and pick one to browse/order from — /t/:slug (Storefront.jsx)
// still does the actual per-business browsing, this page just gets a buyer
// there without needing a direct link.
export default function Discover() {
  const { t } = useLang();
  const navigate = useNavigate();
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({ pageSize: '100' });
    if (debouncedQuery.trim()) params.set('search', debouncedQuery.trim());
    apiFetch(`/businesses?${params.toString()}`)
      .then((data) => { if (!cancelled) setBusinesses(data.businesses || []); })
      .catch(() => { if (!cancelled) setBusinesses([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [debouncedQuery]);

  const filtered = businesses.filter((b) => {
    if (typeFilter === 'product') return b.offersProducts;
    if (typeFilter === 'service') return b.offersServices;
    return true;
  });

  const visit = (business) => {
    setStore(business);
    applyBrandColor(business.primaryColor);
    navigate(`/t/${business.slug}`);
  };

  return (
    <div className="animate-fade-in pb-12">
      <div className="mb-5">
        <h1 className="text-2xl mb-1">{t('Discover businesses')}</h1>
        <p className="m-0 text-sm text-slate-500">
          {t('Find a business selling what you need, then order directly from them.')}
        </p>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('Search businesses by name')}
          className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:border-primary"
        />
      </div>

      <div className="flex flex-wrap gap-2 mb-5">
        {TYPE_OPTIONS.map((opt) => (
          <TypeChip key={opt.value} label={t(opt.label)} active={typeFilter === opt.value} onClick={() => setTypeFilter(opt.value)} />
        ))}
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-500 animate-pulse">{t('Searching businesses...')}</div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Store} title={t('No businesses found')} subtitle={t('Try a different search or filter.')} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((business) => (
            <Card
              key={business.slug}
              variant="subtle"
              className="p-4 cursor-pointer hover:border-primary transition-colors"
              onClick={() => visit(business)}
            >
              <div className="flex items-center gap-3 mb-2">
                {business.logoUrl ? (
                  <img src={business.logoUrl} alt="" className="w-10 h-10 rounded-lg object-contain border border-slate-100" referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-sm shrink-0">
                    {business.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <p className="font-bold text-slate-900 m-0 truncate">{business.name}</p>
              </div>
              {business.tagline && <p className="text-sm text-slate-500 m-0 mb-3 line-clamp-2">{business.tagline}</p>}
              <div className="flex gap-1.5">
                {business.offersProducts && (
                  <span className="text-[0.7rem] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">{t('Products')}</span>
                )}
                {business.offersServices && (
                  <span className="text-[0.7rem] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">{t('Services')}</span>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
