import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { apiFetch } from '../lib/api';
import { Star, Search, ChevronRight } from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';

// How many ranked products to show here. Same ranking metric and endpoint as
// Home's own Popular Products section (getPopularProducts, COUNT DISTINCT
// userId system-wide) — this page just asks for more of it.
const POPULAR_PAGE_LIMIT = 20;

export default function PopularProducts() {
  const { lang, t } = useLang();
  const navigate = useNavigate();

  const [popularProducts, setPopularProducts] = useState([]);
  const [allProducts, setAllProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [catalogueQuery, setCatalogueQuery] = useState('');

  useEffect(() => {
    async function loadData() {
      const [popularResult, prodsResult] = await Promise.allSettled([
        apiFetch(`/products/popular-list?limit=${POPULAR_PAGE_LIMIT}`),
        apiFetch('/products?pageSize=1000')
      ]);

      if (popularResult.status === 'fulfilled') {
        setPopularProducts(popularResult.value.products || []);
      } else {
        console.error('Failed to load popular products:', popularResult.reason);
      }

      if (prodsResult.status === 'fulfilled') {
        setAllProducts(prodsResult.value.products || []);
      } else {
        console.error('Failed to load catalogue:', prodsResult.reason);
      }

      setLoading(false);
    }
    loadData();
  }, []);

  // The rest of the catalogue, excluding whatever's already shown above as
  // "popular" — no point listing the same product card twice on one page.
  const popularIds = useMemo(() => new Set(popularProducts.map(p => p.id)), [popularProducts]);
  const catalogueProducts = useMemo(() => {
    let list = allProducts.filter(p => !popularIds.has(p.id));
    if (catalogueQuery.trim().length > 1) {
      const q = catalogueQuery.toLowerCase();
      list = list.filter(p => p.nameEn.toLowerCase().includes(q) || p.nameHi.includes(q));
    }
    return list;
  }, [allProducts, popularIds, catalogueQuery]);

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading...</div>;
  }

  return (
    <div className="animate-in pb-16">
      {/* ── Popular Products ─────────────────────────────────── */}
      <div className="mb-10">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center text-amber-600">
            <Star size={16} strokeWidth={2.5} fill="currentColor" />
          </div>
          <h1 className="text-lg md:text-xl font-bold text-slate-900">{t('popularProducts')}</h1>
        </div>

        {popularProducts.length === 0 ? (
          <p className="text-sm text-slate-500">
            {lang === 'en' ? 'No popular products yet.' : 'अभी कोई लोकप्रिय उत्पाद नहीं।'}
          </p>
        ) : (
          <div className="bg-gradient-to-br from-[#FFFBEB] to-white border border-amber-200 rounded-2xl p-2 md:p-3">
            <div className="flex flex-col divide-y divide-amber-100">
              {popularProducts.map(p => (
                <button
                  key={p.id}
                  onClick={() => navigate(`/product/${p.id}`)}
                  className="w-full flex items-center gap-3 md:gap-4 p-3 text-left hover:bg-white/60 rounded-xl transition-colors"
                >
                  <img
                    src={p.image}
                    alt=""
                    className="w-14 h-14 md:w-16 md:h-16 rounded-lg object-cover border border-amber-100 bg-white mix-blend-multiply shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="m-0 font-bold text-slate-900 text-sm md:text-base line-clamp-1">
                      {lang === 'en' ? p.nameEn : p.nameHi}
                    </p>
                    <p className="m-0 text-sm text-slate-600">
                      ₹{p.price.toLocaleString('en-IN')} <span className="text-slate-400">/ {lang === 'en' ? p.unitEn : p.unitHi}</span>
                    </p>
                    <p className="m-0 text-xs text-slate-500 font-medium mt-0.5">
                      {lang === 'en'
                        ? `Ordered by ${p.uniqueUserCount} customer${p.uniqueUserCount === 1 ? '' : 's'}`
                        : `${p.uniqueUserCount} ग्राहकों द्वारा ऑर्डर किया गया`}
                    </p>
                  </div>
                  <span className="hidden sm:flex items-center gap-1 shrink-0 font-semibold text-sm text-[#0B5ED7]">
                    {lang === 'en' ? 'View Product' : 'उत्पाद देखें'} <ChevronRight className="h-4 w-4" />
                  </span>
                  <ChevronRight className="h-5 w-5 text-slate-400 shrink-0 sm:hidden" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Full Catalogue ───────────────────────────────────── */}
      <div>
        <h2 className="text-lg md:text-xl font-bold text-slate-900 mb-4">
          {lang === 'en' ? 'Full Catalogue' : 'पूरा कैटलॉग'}
        </h2>

        <div className="flex items-center bg-white rounded-lg px-4 py-3 shadow-sm border border-slate-200 mb-4 focus-within:ring-2 focus-within:ring-[#0B5ED7]/20">
          <Search className="h-5 w-5 text-slate-400 shrink-0" />
          <input
            type="text"
            placeholder={t('search')}
            value={catalogueQuery}
            onChange={e => setCatalogueQuery(e.target.value)}
            className="border-none outline-none w-full text-sm bg-transparent text-slate-900 ml-3 placeholder:text-slate-400"
          />
        </div>

        {catalogueProducts.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-sm bg-white rounded-xl border border-slate-200">
            {lang === 'en' ? 'No products match your search.' : 'आपकी खोज से कोई उत्पाद मेल नहीं खाता।'}
          </div>
        ) : (
          <div className="grid-cols-responsive">
            {catalogueProducts.map(product => (
              <ProductCard key={product.id} product={product} onClick={() => navigate(`/product/${product.id}`)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
