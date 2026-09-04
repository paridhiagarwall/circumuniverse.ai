import { useState, useMemo, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import { apiFetch } from '../lib/api';
import ProductCard from '../components/ui/ProductCard';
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

  const catId = searchParams.get('cat');
  const subId = searchParams.get('sub');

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

  const cat = categories.find(c => c.id === catId);
  const sub = cat?.subcategories.find(s => s.id === subId);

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
    <div className="animate-fade-in" style={{ paddingBottom: '48px' }}>
      {/* Header */}
      <div style={{ marginBottom: '20px' }}>
        <h1 style={{ fontSize: '1.5rem', marginBottom: '4px' }}>{pageTitle}</h1>
        <p style={{ margin: 0, fontSize: '0.875rem' }}>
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
      <div style={{ position: 'sticky', top: 0, zIndex: 10, backgroundColor: '#f8fafc', paddingTop: '10px', paddingBottom: '16px', margin: '-10px -16px 0 -16px', paddingLeft: '16px', paddingRight: '16px' }}>
        <div style={{ display: 'flex', gap: '10px' }}>
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: 'white', padding: '10px 14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
            <Search size={18} color="var(--text-muted)" />
            <input
              type="text" placeholder={t('search')} value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{ border: 'none', outline: 'none', width: '100%', fontSize: '0.95rem', background: 'transparent' }}
            />
            {searchQuery && <button onClick={() => setSearchQuery('')}><X size={16} color="var(--text-muted)" /></button>}
          </div>
          <button
            onClick={() => setShowFilters(v => !v)}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px',
              borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)',
              backgroundColor: activeFilterCount > 0 ? 'var(--primary-color)' : 'white',
              color: activeFilterCount > 0 ? 'white' : 'var(--text-main)',
              fontWeight: '600', cursor: 'pointer', whiteSpace: 'nowrap', fontSize: '0.9rem',
              boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
            }}
          >
            <SlidersHorizontal size={18} />
            {lang === 'en' ? 'Filter' : 'फ़िल्टर'}
            {activeFilterCount > 0 && (
              <span style={{ backgroundColor: 'white', color: 'var(--primary-color)', borderRadius: '50%', width: '18px', height: '18px', fontSize: '0.7rem', fontWeight: '700', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Filter Panel */}
      {showFilters && (
        <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '20px', marginBottom: '16px' }}>

          {/* Sort */}
          <div style={{ marginBottom: '20px' }}>
            <h3 style={{ fontSize: '0.9rem', fontWeight: '700', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
              {lang === 'en' ? 'Sort By' : 'क्रमबद्ध करें'}
            </h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {SORT_OPTIONS.map(opt => (
                <FilterChip key={opt.value} label={lang === 'en' ? opt.labelEn : opt.labelHi} active={sortBy === opt.value} onClick={() => setSortBy(opt.value)} />
              ))}
            </div>
          </div>

          {/* Stock Status */}
          <div style={{ marginBottom: '20px' }}>
            <h3 style={{ fontSize: '0.9rem', fontWeight: '700', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
              {lang === 'en' ? 'Stock Status' : 'स्टॉक स्थिति'}
            </h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {STOCK_OPTIONS.map(opt => (
                <FilterChip key={opt.value} label={lang === 'en' ? opt.labelEn : opt.labelHi} active={stockFilter === opt.value} onClick={() => setStockFilter(opt.value)} />
              ))}
            </div>
          </div>

          {/* Brand */}
          {relevantBrands.length > 0 && (
            <div style={{ marginBottom: '16px' }}>
              <h3 style={{ fontSize: '0.9rem', fontWeight: '700', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
                {lang === 'en' ? 'Brand' : 'ब्रांड'}
              </h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {relevantBrands.map(b => (
                  <FilterChip key={b} label={b} active={selectedBrands.includes(b)} onClick={() => toggleBrand(b)} />
                ))}
              </div>
            </div>
          )}

          {activeFilterCount > 0 && (
            <button
              onClick={clearFilters}
              style={{ marginTop: '8px', color: 'var(--danger-color)', fontWeight: '600', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '4px' }}
            >
              <X size={14} /> {lang === 'en' ? 'Clear all filters' : 'सभी फ़िल्टर हटाएं'}
            </button>
          )}
        </div>
      )}

      {/* Active Filter Summary Row */}
      {activeFilterCount > 0 && !showFilters && (
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px' }}>
          {sortBy !== 'default' && <span style={{ fontSize: '0.8rem', backgroundColor: '#f3f4f6', padding: '3px 10px', borderRadius: '999px', color: 'var(--text-main)' }}>{SORT_OPTIONS.find(o => o.value === sortBy)?.[lang === 'en' ? 'labelEn' : 'labelHi']}</span>}
          {stockFilter !== 'all' && <span style={{ fontSize: '0.8rem', backgroundColor: '#f3f4f6', padding: '3px 10px', borderRadius: '999px', color: 'var(--text-main)' }}>{STOCK_OPTIONS.find(o => o.value === stockFilter)?.[lang === 'en' ? 'labelEn' : 'labelHi']}</span>}
          {selectedBrands.map(b => <span key={b} style={{ fontSize: '0.8rem', backgroundColor: '#f3f4f6', padding: '3px 10px', borderRadius: '999px', color: 'var(--text-main)' }}>{b}</span>)}
          <button onClick={clearFilters} style={{ fontSize: '0.8rem', color: 'var(--danger-color)', fontWeight: '600' }}>✕ {lang === 'en' ? 'Clear' : 'हटाएं'}</button>
        </div>
      )}

      {/* Results */}
      {loading || isFiltering ? (
        <div className="text-center py-12 text-slate-500 animate-pulse">
          {lang === 'en' ? 'Searching products...' : 'उत्पाद खोजे जा रहे हैं...'}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 px-4 bg-white rounded-xl border border-slate-200 shadow-sm mt-4 text-center">
          <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4">
            <span style={{ fontSize: '1.5rem' }}>🔍</span>
          </div>
          <h3 className="text-lg font-bold text-slate-900 mb-2">
            {lang === 'en' ? 'No products found' : 'कोई उत्पाद नहीं मिला'}
          </h3>
          <p className="text-slate-500 mb-6 text-sm">
            {lang === 'en' 
              ? 'Try adjusting your filters, or request a custom product.' 
              : 'अपने फ़िल्टर समायोजित करने का प्रयास करें, या कस्टम उत्पाद का अनुरोध करें।'}
          </p>
          <div className="flex gap-3">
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
        </div>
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
