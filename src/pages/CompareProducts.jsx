import { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { useCart } from '../contexts/CartContext';
import EmptyState from '../components/ui/EmptyState';
import { Button } from '../components/ui/Button';
import { X, Columns3, Plus, Minus, ArrowLeft } from 'lucide-react';
import { useLang } from '../lib/i18n';

// No new backend endpoint (issue #111: "no way to compare two or more
// products side by side") — the ids come from the catalogue's compare tray
// via the URL (?ids=a,b,c), so this page is itself shareable/linkable, and
// each product is re-fetched fresh through the existing GET /products/:id
// rather than trusting anything passed through navigation state.
const MAX_COMPARE = 4;

export default function CompareProducts() {
  const { t, tf } = useLang();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToCart, updateQty, cart } = useCart();
  const ids = useMemo(() => [...new Set(searchParams.get('ids')?.split(',').filter(Boolean) || [])].slice(0, MAX_COMPARE), [searchParams]);

  const [products, setProducts] = useState([]);
  const [missingCount, setMissingCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (ids.length === 0) { setProducts([]); setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    Promise.allSettled(ids.map(id => apiFetch(`/products/${id}`))).then(results => {
      if (cancelled) return;
      const found = results.filter(r => r.status === 'fulfilled').map(r => r.value);
      setProducts(found);
      setMissingCount(results.length - found.length);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [ids]);

  const removeProduct = (id) => {
    const remaining = ids.filter(x => x !== id);
    if (remaining.length === 0) { navigate('/catalogue'); return; }
    navigate(`/compare?ids=${remaining.join(',')}`, { replace: true });
  };

  if (loading) return <div className="p-12 text-center text-slate-500">{t('Loading comparison...')}</div>;

  if (products.length === 0) {
    return (
      <EmptyState
        className="animate-in fade-in max-w-3xl mx-auto min-h-[60vh]"
        icon={Columns3} size="lg" titleAs="h1"
        title={t('Nothing to compare')}
        subtitle={t('Pick two or more products from the catalogue to compare them side by side.')}
      >
        <Button className="mt-4 bg-cta hover:bg-cta-hover text-cta-foreground font-bold h-12 px-6 rounded-xl shadow-xs" onClick={() => navigate('/catalogue')}>
          {t('Browse Catalogue')}
        </Button>
      </EmptyState>
    );
  }

  // Union of every spec key any compared product has, in first-seen order —
  // a spec only some products have still gets a row, showing "—" for the rest.
  const specKeys = [];
  products.forEach(p => (p.specs || []).forEach(s => { if (!specKeys.includes(s.keyEn)) specKeys.push(s.keyEn); }));

  const rows = [
    { label: 'Price', render: (p) => `₹${p.price.toLocaleString('en-IN')} / ${tf(p, 'unit')}` },
    { label: 'Brand', render: (p) => p.brand || '—' },
    { label: 'Availability', render: (p) => (p.inStock ? 'In Stock' : 'Out of Stock') },
    { label: 'Minimum Order', render: (p) => (p.minOrder > 1 ? `${p.minOrder} ${tf(p, 'unit')}` : '—') },
    ...specKeys.map(key => ({
      label: key,
      render: (p) => p.specs?.find(s => s.keyEn === key)?.valEn || '—',
    })),
  ];

  return (
    <div className="animate-in fade-in pb-12">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => navigate('/catalogue')} className="text-slate-500 hover:text-slate-700 shrink-0">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-2xl font-bold text-slate-900 m-0">{t('Compare Products')}</h1>
      </div>

      {missingCount > 0 && (
        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2 mb-4">
          {`${missingCount} product${missingCount === 1 ? '' : 's'} in this comparison ${missingCount === 1 ? 'is' : 'are'} no longer available and ${missingCount === 1 ? "wasn't" : "weren't"} shown.`}
        </p>
      )}

      <div className="overflow-x-auto -mx-4 px-4">
        <table className="w-full border-collapse min-w-[560px]">
          <thead>
            <tr>
              <th className="w-32 shrink-0" />
              {products.map(p => (
                <th key={p.id} className="p-3 align-top text-left bg-white border border-slate-200 rounded-t-xl min-w-[180px]">
                  <div className="flex justify-end mb-2">
                    <button onClick={() => removeProduct(p.id)} aria-label={`Remove ${tf(p, 'name')} from comparison`} className="text-slate-400 hover:text-slate-600">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <img
                    src={p.image} alt="" onClick={() => navigate(`/product/${p.id}`)}
                    className="w-full h-28 object-cover rounded-lg bg-slate-50 mix-blend-multiply border border-slate-100 cursor-pointer mb-2"
                  />
                  <p onClick={() => navigate(`/product/${p.id}`)} className="font-bold text-sm text-slate-900 leading-snug m-0 cursor-pointer hover:text-primary line-clamp-2">
                    {tf(p, 'name')}
                  </p>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.label} className={i % 2 === 0 ? 'bg-slate-50/60' : 'bg-white'}>
                <td className="p-3 text-xs font-bold uppercase tracking-wide text-slate-500 border-l border-r border-slate-200 align-middle">
                  {row.label}
                </td>
                {products.map(p => (
                  <td key={p.id} className="p-3 text-sm text-slate-800 border-r border-slate-200 align-middle min-w-[180px]">
                    {row.render(p)}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <td className="p-3 border-l border-r border-b border-slate-200 rounded-bl-xl" />
              {products.map(p => {
                const inCart = cart.find(i => i.productId === p.id || i.id === p.id);
                return (
                  <td key={p.id} className="p-3 border-r border-b border-slate-200 last:rounded-br-xl">
                    {inCart ? (
                      <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg p-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => updateQty(inCart.id, inCart.type, inCart.qty - 1)}>
                          <Minus className="h-4 w-4" />
                        </Button>
                        <span className="font-bold text-sm">{inCart.qty}</span>
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => updateQty(inCart.id, inCart.type, inCart.qty + 1)}>
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <Button
                        disabled={!p.inStock}
                        onClick={() => addToCart({ id: p.id, type: 'catalog', nameEn: p.nameEn, nameHi: p.nameHi, price: p.price, unitEn: p.unitEn, unitHi: p.unitHi, image: p.image })}
                        className={`w-full h-9 text-xs font-bold rounded-lg ${p.inStock ? 'bg-cta hover:bg-cta-hover text-cta-foreground' : 'bg-slate-100 text-slate-400'}`}
                      >
                        {p.inStock ? t('+ Add to Cart') : t('Unavailable')}
                      </Button>
                    )}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
