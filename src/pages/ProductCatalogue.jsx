import { useState, useMemo, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import { apiFetch } from '../lib/api';
import ProductCard from '../components/ui/ProductCard';
import EmptyState from '../components/ui/EmptyState';
import { Search, SlidersHorizontal, X, Zap, Clock } from 'lucide-react';

const SORT_OPTIONS = [
  { value: 'default', labelEn: 'Default', labelHi: 'डिफ़ॉल्ट' },
  { value: 'price_asc', labelEn: 'Price: Low to High', labelHi: 'कीमत: कम से ज़्यादा' },
  { value: 'price_desc', labelEn: 'Price: High to Low', labelHi: 'कीमत: ज़्यादा से कम' },
  { value: 'orders_desc', labelEn: 'Most Ordered', labelHi: 'सबसे ज़्यादा ऑर्डर' },
  { value: 'orders_asc', labelEn: 'Least Ordered', labelHi: 'सबसे कम ऑर्डर' },
];

const STOCK_OPTIONS = [
  { value: 'all', labelEn: 'All Products', labelHi: 'सभी उत्पाद' },
  { value: 'in_stock', labelEn: 'In Stock', labelHi: 'स्टॉक में' },
  { value: 'out_of_stock', labelEn: 'Out of Stock', labelHi: 'स्टॉक में नहीं' },
  { value: 'request', labelEn: 'Request to Order', labelHi: 'ऑर्डर का अनुरोध' },
];

function FilterChip({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-1.5 rounded-full text-sm font-bold border-2 transition-all duration-200 ease-in-out cursor-pointer whitespace-nowrap ${
        active 
          ? 'bg-[#0B5ED7] border-[#0B5ED7] text-white hover:bg-[#0B5ED7] hover:text-white' 
          : 'bg-white border-slate-200 text-slate-600 hover:bg-[#0B5ED7] hover:border-[#0B5ED7] hover:text-white'
      }`}
    >
      {label}
    </button>
  );
}

export default function ProductCatalogue() {
  const { lang, t } = useLang();
  const { orderType, setOrderType } = useCart();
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
  const [selectedBrands, setSelectedBrands] = useState([]);
  const [showFilters, setShowFilters] = useState(false);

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
    ? (lang === 'en' ? sub.nameEn : sub.nameHi)
    : cat
      ? (lang === 'en' ? cat.nameEn : cat.nameHi)
      : t('catalogue');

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

  const activeFilterCount = (selectedBrands.length > 0 ? 1 : 0) + (stockFilter !== 'all' ? 1 : 0) + (sortBy !== 'default' ? 1 : 0);

  const filteredProducts = useMemo(() => {
    let list = products.filter(p => {
      if (catId && subId) return p.categoryId === catId && p.subcategoryId === subId;
      if (catId) return p.categoryId === catId;
      return true;
    });

    if (debouncedSearchQuery.trim()) {
      const q = debouncedSearchQuery.toLowerCase();
      list = list.filter(p => p.nameEn.toLowerCase().includes(q) || p.nameHi.includes(q));
    }

    if (selectedBrands.length > 0) {
      list = list.filter(p => selectedBrands.includes(p.brand));
    }

    if (stockFilter === 'in_stock') list = list.filter(p => p.inStock);
    else if (stockFilter === 'out_of_stock') list = list.filter(p => !p.inStock);
    else if (stockFilter === 'request') list = list.filter(p => !p.inStock);

    if (sortBy === 'price_asc') list = [...list].sort((a, b) => a.price - b.price);
    else if (sortBy === 'price_desc') list = [...list].sort((a, b) => b.price - a.price);
    else if (sortBy === 'orders_desc') list = [...list].sort((a, b) => (b.ordersCount || 0) - (a.ordersCount || 0));
    else if (sortBy === 'orders_asc') list = [...list].sort((a, b) => (a.ordersCount || 0) - (b.ordersCount || 0));

    return list;
  }, [catId, subId, debouncedSearchQuery, selectedBrands, stockFilter, sortBy, products]);

  const clearFilters = () => {
    setSortBy('default'); setStockFilter('all'); setSelectedBrands([]);
  };

  return (
    <div className="animate-fade-in pb-12">
      {/* Header */}
      <div className="mb-5">
        <h1 className="text-2xl mb-1">{pageTitle}</h1>
        <p className="m-0 text-sm">
          {filteredProducts.length} {lang === 'en' ? 'products' : 'उत्पाद'}
        </p>
      </div>

      {/* Order Type Toggle */}
      <div className="flex bg-slate-100 p-1 rounded-xl mb-6 border border-slate-200">
        {[{ v: 'now', icon: <Zap size={16} />, en: 'Order Now', hi: 'अभी ऑर्डर' }, { v: 'later', icon: <Clock size={16} />, en: 'Order for Later', hi: 'बाद के लिए' }].map(opt => {
          const isActive = orderType === opt.v;
          return (
            <button
              key={opt.v}
              onClick={() => setOrderType(opt.v)}
              className={`flex-1 py-2.5 rounded-xl flex items-center justify-center gap-2 text-sm font-bold transition-all duration-200 ease-in-out ${
                isActive ? 'bg-[#0B5ED7] text-white shadow-sm hover:bg-[#0B5ED7] hover:text-white' : 'bg-transparent text-slate-600 hover:bg-[#0B5ED7] hover:text-white'
              }`}
            >
              {opt.icon} {lang === 'en' ? opt.en : opt.hi}
            </button>
          )
        })}
      </div>

      {/* Search + Filter Bar (Sticky) */}
      <div className="sticky top-0 z-10 bg-slate-50 pt-[10px] pb-4 -mx-4 -mt-[10px] px-4">
        <div className="flex gap-2.5">
          <div className="flex-1 flex items-center gap-2.5 bg-white py-2.5 px-3.5 rounded-[var(--radius-md)] border border-[color:var(--border-color)] shadow-[0_2px_4px_rgba(0,0,0,0.02)]">
            <Search size={18} className="text-[color:var(--text-muted)]" />
            <input
              type="text" placeholder={t('search')} value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="border-none outline-none w-full text-[0.95rem] bg-transparent"
            />
            {searchQuery && <button onClick={() => setSearchQuery('')}><X size={16} className="text-[color:var(--text-muted)]" /></button>}
          </div>
          <button
            onClick={() => setShowFilters(v => !v)}
            className={`flex items-center gap-1.5 py-2.5 px-4 rounded-[var(--radius-md)] border border-[color:var(--border-color)] font-semibold cursor-pointer whitespace-nowrap text-[0.9rem] shadow-[0_2px_4px_rgba(0,0,0,0.02)] ${
              activeFilterCount > 0 ? 'bg-[color:var(--primary-color)] text-white' : 'bg-white text-[color:var(--text-main)]'
            }`}
          >
            <SlidersHorizontal size={18} />
            {lang === 'en' ? 'Filter' : 'फ़िल्टर'}
            {activeFilterCount > 0 && (
              <span className="bg-white text-[color:var(--primary-color)] rounded-full w-[18px] h-[18px] text-[0.7rem] font-bold flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Filter Panel */}
      {showFilters && (
        <div className="bg-white border border-[color:var(--border-color)] rounded-[var(--radius-md)] p-5 mb-4">

          {/* Sort */}
          <div className="mb-5">
            <h3 className="text-[0.9rem] font-bold mb-2.5 uppercase tracking-wider text-[color:var(--text-muted)]">
              {lang === 'en' ? 'Sort By' : 'क्रमबद्ध करें'}
            </h3>
            <div className="flex flex-wrap gap-2">
              {SORT_OPTIONS.map(opt => (
                <FilterChip key={opt.value} label={lang === 'en' ? opt.labelEn : opt.labelHi} active={sortBy === opt.value} onClick={() => setSortBy(opt.value)} />
              ))}
            </div>
          </div>

          {/* Stock Status */}
          <div className="mb-5">
            <h3 className="text-[0.9rem] font-bold mb-2.5 uppercase tracking-wider text-[color:var(--text-muted)]">
              {lang === 'en' ? 'Stock Status' : 'स्टॉक स्थिति'}
            </h3>
            <div className="flex flex-wrap gap-2">
              {STOCK_OPTIONS.map(opt => (
                <FilterChip key={opt.value} label={lang === 'en' ? opt.labelEn : opt.labelHi} active={stockFilter === opt.value} onClick={() => setStockFilter(opt.value)} />
              ))}
            </div>
          </div>

          {/* Brand */}
          {relevantBrands.length > 0 && (
            <div className="mb-4">
              <h3 className="text-[0.9rem] font-bold mb-2.5 uppercase tracking-wider text-[color:var(--text-muted)]">
                {lang === 'en' ? 'Brand' : 'ब्रांड'}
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
              className="mt-2 text-[color:var(--danger-color)] font-semibold text-sm flex items-center gap-1"
            >
              <X size={14} /> {lang === 'en' ? 'Clear all filters' : 'सभी फ़िल्टर हटाएं'}
            </button>
          )}
        </div>
      )}

      {/* Active Filter Summary Row */}
      {activeFilterCount > 0 && !showFilters && (
        <div className="flex gap-1.5 flex-wrap mb-3">
          {sortBy !== 'default' && <span className="text-[0.8rem] bg-gray-100 py-[3px] px-2.5 rounded-full text-[color:var(--text-main)]">{SORT_OPTIONS.find(o => o.value === sortBy)?.[lang === 'en' ? 'labelEn' : 'labelHi']}</span>}
          {stockFilter !== 'all' && <span className="text-[0.8rem] bg-gray-100 py-[3px] px-2.5 rounded-full text-[color:var(--text-main)]">{STOCK_OPTIONS.find(o => o.value === stockFilter)?.[lang === 'en' ? 'labelEn' : 'labelHi']}</span>}
          {selectedBrands.map(b => <span key={b} className="text-[0.8rem] bg-gray-100 py-[3px] px-2.5 rounded-full text-[color:var(--text-main)]">{b}</span>)}
          <button onClick={clearFilters} className="text-[0.8rem] text-[color:var(--danger-color)] font-semibold">✕ {lang === 'en' ? 'Clear' : 'हटाएं'}</button>
        </div>
      )}

      {/* Results */}
      {loading || isFiltering ? (
        <div className="text-center py-12 text-slate-500 animate-pulse">
          {lang === 'en' ? 'Searching products...' : 'उत्पाद खोजे जा रहे हैं...'}
        </div>
      ) : filteredProducts.length === 0 ? (
        <EmptyState
          className="py-16 bg-white rounded-xl border border-slate-200 shadow-sm mt-4"
          emoji="🔍" size="sm"
          title={lang === 'en' ? 'No products found' : 'कोई उत्पाद नहीं मिला'}
          subtitle={lang === 'en'
            ? 'Try adjusting your filters, or request a custom product.'
            : 'अपने फ़िल्टर समायोजित करने का प्रयास करें, या कस्टम उत्पाद का अनुरोध करें।'}
        >
          <div className="flex gap-3 mt-4">
            {(activeFilterCount > 0 || debouncedSearchQuery) && (
              <button
                onClick={() => { clearFilters(); setSearchQuery(''); }}
                className="px-5 py-2.5 rounded-lg font-bold text-sm bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
              >
                {lang === 'en' ? 'Clear Filters' : 'फ़िल्टर हटाएं'}
              </button>
            )}
            <button
              onClick={() => navigate('/add-requirement')}
              className="px-5 py-2.5 rounded-lg font-bold text-sm bg-[#0B5ED7] hover:bg-[#083B8A] text-white shadow-sm transition-colors"
            >
              + {lang === 'en' ? 'Submit Your Suggestion' : 'अपना सुझाव भेजें'}
            </button>
          </div>
        </EmptyState>
      ) : (
        <div className="grid-cols-responsive">
          {filteredProducts.map(product => (
            <ProductCard key={product.id} product={product} onClick={() => navigate(`/product/${product.id}`)} />
          ))}
        </div>
      )}
    </div>
  );
}
