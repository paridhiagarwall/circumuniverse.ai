import { useState, useMemo, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import ProductCard from '../components/ui/ProductCard';
import EmptyState from '../components/ui/EmptyState';
import { Search, SlidersHorizontal, X, Columns3, ArrowRight } from 'lucide-react';
import { useLang } from '../lib/i18n';

const COMPARE_LIMIT = 4;

const SORT_OPTIONS = [
  { value: 'default', label: 'Default' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'orders_desc', label: 'Most Ordered' },
  { value: 'orders_asc', label: 'Least Ordered' },
];

const STOCK_OPTIONS = [
  { value: 'all', label: 'All Products' },
  { value: 'in_stock', label: 'In Stock' },
  { value: 'out_of_stock', label: 'Out of Stock' },
  { value: 'request', label: 'Request to Order' },
];

const TYPE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'product', label: 'Products' },
  { value: 'service', label: 'Services' },
];

function FilterChip({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-1.5 rounded-full text-sm font-bold border-2 transition-all duration-200 ease-in-out cursor-pointer whitespace-nowrap ${
        active 
          ? 'bg-primary border-primary text-white hover:bg-primary hover:text-white' 
          : 'bg-white border-slate-200 text-slate-600 hover:bg-primary hover:border-primary hover:text-white'
      }`}
    >
      {label}
    </button>
  );
}

export default function ProductCatalogue() {
  const { t, tf } = useLang();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Accepts either an id or a slug in the URL — slug is what Home now links
  // with (readable URLs), id is kept working for any link built before that.
  const catParam = searchParams.get('cat');
  const subParam = searchParams.get('sub');

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [isFiltering, setIsFiltering] = useState(false);
  const [sortBy, setSortBy] = useState('default');
  const [stockFilter, setStockFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [selectedBrands, setSelectedBrands] = useState([]);
  const [showFilters, setShowFilters] = useState(false);

  // Typo-tolerant fallback (issue #105): the search box above is a plain
  // client-side substring filter over the already-loaded catalogue, and a
  // misspelling just finds nothing there — the server's own fuzzy match
  // (pg_trgm, same productController.js change) is only consulted once that
  // exact filter has already drawn a blank, so a search that works today
  // never waits on an extra request.
  const [fuzzyResults, setFuzzyResults] = useState([]);
  const [fuzzyQuery, setFuzzyQuery] = useState('');
  const [fuzzySearching, setFuzzySearching] = useState(false);

  // Product comparison (issue #111): selection lives only in this page's own
  // state, not persisted — a compare tray is a short-lived task, and the
  // selected ids travel to /compare in the URL itself, so the result is
  // shareable/linkable without needing any storage plumbing.
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState([]);

  const toggleCompare = (id) => {
    setCompareIds(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= COMPARE_LIMIT) {
        alert(`You can compare up to ${COMPARE_LIMIT} products at a time.`);
        return prev;
      }
      return [...prev, id];
    });
  };

  const exitCompareMode = () => {
    setCompareMode(false);
    setCompareIds([]);
  };

  useEffect(() => {
    setIsFiltering(true);
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
      setIsFiltering(false);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    async function loadData() {
      try {
        const [catsData, prodsData] = await Promise.all([
          apiFetch('/categories'),
          // GET /products defaults to a 10-item page. This page has no
          // pagination UI — it loads once and filters/sorts/searches
          // client-side over the full list, so it was silently only ever
          // showing the first 10 of however many products actually exist.
          apiFetch('/products?pageSize=1000')
        ]);
        setCategories(catsData);
        setProducts(prodsData.products || []);
      } catch (error) {
        console.error('Failed to load catalogue data:', error);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const cat = categories.find(c => c.id === catParam || c.slug === catParam);
  const sub = cat?.subcategories.find(s => s.id === subParam || s.slug === subParam);
  // Every filter below compares against the resolved category/subcategory's
  // real id, never the raw URL param — that's what makes both id- and
  // slug-based links work identically.
  const catId = cat?.id ?? null;
  const subId = sub?.id ?? null;

  let pageTitle = sub
    ? tf(sub, 'name')
    : cat
      ? tf(cat, 'name')
      : t('Catalogue');

  // Brands relevant to this category/subcategory
  const relevantBrands = useMemo(() => {
    const base = products.filter(p => {
      if (catId && subId) return p.categoryId === catId && p.subcategoryId === subId;
      if (catId) return p.categoryId === catId;
      return true;
    });
    return [...new Set(base.map(p => p.brand).filter(Boolean))].sort();
  }, [catId, subId]);

  const toggleBrand = (brand) => {
    setSelectedBrands(prev =>
      prev.includes(brand) ? prev.filter(b => b !== brand) : [...prev, brand]
    );
  };

  const activeFilterCount = (selectedBrands.length > 0 ? 1 : 0) + (stockFilter !== 'all' ? 1 : 0) + (typeFilter !== 'all' ? 1 : 0) + (sortBy !== 'default' ? 1 : 0);

  const filteredProducts = useMemo(() => {
    let list = products.filter(p => {
      if (catId && subId) return p.categoryId === catId && p.subcategoryId === subId;
      if (catId) return p.categoryId === catId;
      return true;
    });

    if (debouncedSearchQuery.trim()) {
      const q = debouncedSearchQuery.toLowerCase();
      list = list.filter(p => `${p.nameEn} ${p.nameHi || ''}`.toLowerCase().includes(q));
    }

    if (selectedBrands.length > 0) {
      list = list.filter(p => selectedBrands.includes(p.brand));
    }

    if (stockFilter === 'in_stock') list = list.filter(p => p.inStock);
    else if (stockFilter === 'out_of_stock') list = list.filter(p => !p.inStock);
    else if (stockFilter === 'request') list = list.filter(p => !p.inStock);

    if (typeFilter !== 'all') list = list.filter(p => (p.type || 'product') === typeFilter);

    if (sortBy === 'price_asc') list = [...list].sort((a, b) => a.price - b.price);
    else if (sortBy === 'price_desc') list = [...list].sort((a, b) => b.price - a.price);
    else if (sortBy === 'orders_desc') list = [...list].sort((a, b) => (b.ordersCount || 0) - (a.ordersCount || 0));
    else if (sortBy === 'orders_asc') list = [...list].sort((a, b) => (a.ordersCount || 0) - (b.ordersCount || 0));

    return list;
  }, [catId, subId, debouncedSearchQuery, selectedBrands, stockFilter, typeFilter, sortBy, products]);

  useEffect(() => {
    const q = debouncedSearchQuery.trim();
    if (!q || filteredProducts.length > 0) { setFuzzyResults([]); setFuzzyQuery(''); return; }
    let cancelled = false;
    setFuzzySearching(true);
    const params = new URLSearchParams({ keyword: q });
    if (catId) params.set('category', catId);
    if (subId) params.set('subcategory', subId);
    apiFetch(`/products?${params.toString()}`)
      .then(data => {
        if (cancelled) return;
        setFuzzyResults(data.fuzzyMatch ? (data.products || []) : []);
        setFuzzyQuery(q);
      })
      .catch(() => { if (!cancelled) { setFuzzyResults([]); setFuzzyQuery(q); } })
      .finally(() => { if (!cancelled) setFuzzySearching(false); });
    return () => { cancelled = true; };
  }, [debouncedSearchQuery, filteredProducts.length, catId, subId]);

  const showFuzzyResults = fuzzyQuery === debouncedSearchQuery.trim() && fuzzyResults.length > 0;

  const clearFilters = () => {
    setSortBy('default'); setStockFilter('all'); setTypeFilter('all'); setSelectedBrands([]);
  };

  return (
    <div className="animate-fade-in pb-12">
      {/* Header */}
      <div className="mb-5">
        <h1 className="text-2xl mb-1">{pageTitle}</h1>
        <p className="m-0 text-sm">
          {filteredProducts.length} {t('products')}
        </p>
      </div>

      {/* Search + Filter Bar (Sticky) */}
      <div className="sticky top-0 z-10 bg-slate-50 pt-[10px] pb-4 -mx-4 mt-[-10px] px-4">
        <div className="flex gap-2.5">
          <div className="flex-1 flex items-center gap-2.5 bg-white py-2.5 px-3.5 rounded-md border border-(--border-color) shadow-[0_2px_4px_rgba(0,0,0,0.02)]">
            <Search size={18} className="text-(--text-muted)" />
            <input
              type="text" placeholder={t('Search products...')} value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="border-none outline-hidden w-full text-[0.95rem] bg-transparent"
            />
            {searchQuery && <button onClick={() => setSearchQuery('')}><X size={16} className="text-(--text-muted)" /></button>}
          </div>
          <button
            onClick={() => setShowFilters(v => !v)}
            className={`flex items-center gap-1.5 py-2.5 px-4 rounded-md border border-(--border-color) font-semibold cursor-pointer whitespace-nowrap text-[0.9rem] shadow-[0_2px_4px_rgba(0,0,0,0.02)] ${
              activeFilterCount > 0 ? 'bg-(--primary-color) text-white' : 'bg-white text-(--text-main)'
            }`}
          >
            <SlidersHorizontal size={18} />
            {t('Filter')}
            {activeFilterCount > 0 && (
              <span className="bg-white text-(--primary-color) rounded-full w-[18px] h-[18px] text-[0.7rem] font-bold flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
          <button
            onClick={() => (compareMode ? exitCompareMode() : setCompareMode(true))}
            className={`flex items-center gap-1.5 py-2.5 px-4 rounded-md border border-(--border-color) font-semibold cursor-pointer whitespace-nowrap text-[0.9rem] shadow-[0_2px_4px_rgba(0,0,0,0.02)] ${
              compareMode ? 'bg-(--primary-color) text-white' : 'bg-white text-(--text-main)'
            }`}
          >
            <Columns3 size={18} />
            {compareMode ? (t('Cancel')) : (t('Compare'))}
          </button>
        </div>
      </div>

      {/* Filter Panel */}
      {showFilters && (
        <div className="bg-white border border-(--border-color) rounded-md p-5 mb-4">

          {/* Sort */}
          <div className="mb-5">
            <h3 className="text-[0.9rem] font-bold mb-2.5 uppercase tracking-wider text-(--text-muted)">
              {t('Sort By')}
            </h3>
            <div className="flex flex-wrap gap-2">
              {SORT_OPTIONS.map(opt => (
                <FilterChip key={opt.value} label={opt.label} active={sortBy === opt.value} onClick={() => setSortBy(opt.value)} />
              ))}
            </div>
          </div>

          {/* Listing Type */}
          <div className="mb-5">
            <h3 className="text-[0.9rem] font-bold mb-2.5 uppercase tracking-wider text-(--text-muted)">
              {t('Type')}
            </h3>
            <div className="flex flex-wrap gap-2">
              {TYPE_OPTIONS.map(opt => (
                <FilterChip key={opt.value} label={opt.label} active={typeFilter === opt.value} onClick={() => setTypeFilter(opt.value)} />
              ))}
            </div>
          </div>

          {/* Stock Status */}
          <div className="mb-5">
            <h3 className="text-[0.9rem] font-bold mb-2.5 uppercase tracking-wider text-(--text-muted)">
              {t('Stock Status')}
            </h3>
            <div className="flex flex-wrap gap-2">
              {STOCK_OPTIONS.map(opt => (
                <FilterChip key={opt.value} label={opt.label} active={stockFilter === opt.value} onClick={() => setStockFilter(opt.value)} />
              ))}
            </div>
          </div>

          {/* Brand */}
          {relevantBrands.length > 0 && (
            <div className="mb-4">
              <h3 className="text-[0.9rem] font-bold mb-2.5 uppercase tracking-wider text-(--text-muted)">
                {t('Brand')}
              </h3>
              <div className="flex flex-wrap gap-2">
                {relevantBrands.map(b => (
                  <FilterChip key={b} label={b} active={selectedBrands.includes(b)} onClick={() => toggleBrand(b)} />
                ))}
              </div>
            </div>
          )}

          {activeFilterCount > 0 && (
            <button
              onClick={clearFilters}
              className="mt-2 text-(--danger-color) font-semibold text-sm flex items-center gap-1"
            >
              <X size={14} /> {t('Clear all filters')}
            </button>
          )}
        </div>
      )}

      {/* Active Filter Summary Row */}
      {activeFilterCount > 0 && !showFilters && (
        <div className="flex gap-1.5 flex-wrap mb-3">
          {sortBy !== 'default' && <span className="text-[0.8rem] bg-gray-100 py-[3px] px-2.5 rounded-full text-(--text-main)">{SORT_OPTIONS.find(o => o.value === sortBy)?.['labelEn']}</span>}
          {stockFilter !== 'all' && <span className="text-[0.8rem] bg-gray-100 py-[3px] px-2.5 rounded-full text-(--text-main)">{STOCK_OPTIONS.find(o => o.value === stockFilter)?.['labelEn']}</span>}
          {typeFilter !== 'all' && <span className="text-[0.8rem] bg-gray-100 py-[3px] px-2.5 rounded-full text-(--text-main)">{TYPE_OPTIONS.find(o => o.value === typeFilter)?.['label']}</span>}
          {selectedBrands.map(b => <span key={b} className="text-[0.8rem] bg-gray-100 py-[3px] px-2.5 rounded-full text-(--text-main)">{b}</span>)}
          <button onClick={clearFilters} className="text-[0.8rem] text-(--danger-color) font-semibold">✕ {t('Clear')}</button>
        </div>
      )}

      {/* Results */}
      {loading || isFiltering ? (
        <div className="text-center py-12 text-slate-500 animate-pulse">
          {t('Searching products...')}
        </div>
      ) : filteredProducts.length === 0 && showFuzzyResults ? (
        <div className="mt-4">
          <p className="text-sm text-slate-500 mb-3">
            {`No exact match for "${debouncedSearchQuery.trim()}" — showing similar products:`}
          </p>
          <div className="grid-cols-responsive">
            {fuzzyResults.map(product => (
              <ProductCard key={product.id} product={product} onClick={() => navigate(`/product/${product.id}`)} />
            ))}
          </div>
        </div>
      ) : filteredProducts.length === 0 ? (
        <EmptyState
          className="py-16 bg-white rounded-xl border border-slate-200 shadow-xs mt-4"
          emoji="🔍" size="sm"
          title={fuzzySearching ? 'Searching...' : 'No products found'}
          subtitle={fuzzySearching ? 'Checking for similar products.' : 'Try adjusting your filters, or request a custom product.'}
        >
          {!fuzzySearching && (
            <div className="flex gap-3 mt-4">
              {(activeFilterCount > 0 || debouncedSearchQuery) && (
                <button
                  onClick={() => { clearFilters(); setSearchQuery(''); }}
                  className="px-5 py-2.5 rounded-lg font-bold text-sm bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                >
                  {t('Clear Filters')}
                </button>
              )}
              <button
                onClick={() => navigate('/add-requirement')}
                className="px-5 py-2.5 rounded-lg font-bold text-sm bg-primary hover:bg-primary-hover text-white shadow-xs transition-colors"
              >
                + {t('Submit Your Suggestion')}
              </button>
            </div>
          )}
        </EmptyState>
      ) : (
        <div className="grid-cols-responsive">
          {filteredProducts.map(product => (
            <ProductCard
              key={product.id}
              product={product}
              onClick={() => navigate(`/product/${product.id}`)}
              compareMode={compareMode}
              compareSelected={compareIds.includes(product.id)}
              onToggleCompare={toggleCompare}
            />
          ))}
        </div>
      )}

      {/* Floating compare tray — only once at least one product is picked. */}
      {compareMode && compareIds.length > 0 && (
        <div className="fixed bottom-[76px] md:bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 bg-slate-900 text-white pl-5 pr-2 py-2 rounded-full shadow-xl">
          <span className="font-semibold text-sm whitespace-nowrap">
            {compareIds.length} {compareIds.length === 1 ? t('product') : t('products')} {t('selected')}
          </span>
          <button
            onClick={() => navigate(`/compare?ids=${compareIds.join(',')}`)}
            disabled={compareIds.length < 2}
            className="flex items-center gap-1.5 bg-primary hover:bg-primary-hover disabled:bg-slate-600 disabled:cursor-not-allowed text-white font-bold text-sm px-4 py-2 rounded-full transition-colors whitespace-nowrap"
          >
            {t('Compare')} <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
