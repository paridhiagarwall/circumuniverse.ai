import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import { apiFetch } from '../lib/api';
import { Search, ChevronRight, PlusCircle, Package, ArrowRight, HelpCircle, Box } from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';
import { Button } from '../components/ui/Button';

export default function Home() {
  const { lang, t } = useLang();
  const navigate = useNavigate();
  const { orderType, setOrderType } = useCart();

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [popularProduct, setPopularProduct] = useState(null);
  const [expandedCategory, setExpandedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      // allSettled, not all: these are three independent data sources. A failure
      // in one (e.g. /products/popular erroring) must not prevent the other two
      // from rendering — each section degrades to its own empty state on its own.
      const [catsResult, prodsResult, popularResult] = await Promise.allSettled([
        apiFetch('/categories'),
        apiFetch('/products'),
        apiFetch('/products/popular')
      ]);

      if (catsResult.status === 'fulfilled') {
        setCategories(catsResult.value);
      } else {
        console.error('Failed to load categories:', catsResult.reason);
      }

      if (prodsResult.status === 'fulfilled') {
        setProducts(prodsResult.value.products || []);
      } else {
        console.error('Failed to load products:', prodsResult.reason);
      }

      // Backend computes this (COUNT DISTINCT userId across eligible orders,
      // system-wide) — never derived from the products list on the client.
      if (popularResult.status === 'fulfilled') {
        setPopularProduct(popularResult.value.product || null);
      } else {
        console.error('Failed to load popular product:', popularResult.reason);
      }

      setLoading(false);
    }
    loadData();
  }, []);

  const handleSearch = (e) => {
    const q = e.target.value;
    setSearchQuery(q);
    if (q.trim().length > 1) {
      setSearchResults(products.filter(p =>
        p.nameEn.toLowerCase().includes(q.toLowerCase()) || p.nameHi.includes(q)
      ));
    } else {
      setSearchResults([]);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading...</div>;
  }

  return (
    <div className="animate-in pb-16">
      
      {/* ── Hero Section ─────────────────────────────────────── */}
      <div className="bg-gradient-to-br from-[#0B5ED7] to-[#083B8A] rounded-2xl p-6 md:p-12 mb-8 text-center md:text-left shadow-lg relative overflow-hidden">
        {/* Subtle decorative background */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3 pointer-events-none" />

        <div className="relative z-10 max-w-2xl mx-auto md:mx-0">
          <h1 className="text-white text-3xl md:text-4xl font-bold mb-4 leading-tight">
            {lang === 'en' ? 'What do you need?' : 'आपको क्या चाहिए?'}
          </h1>
          
          {/* Search Bar */}
          <div className="relative mb-6">
            <div className="flex items-center bg-white rounded-lg px-4 py-3 shadow-md focus-within:ring-4 focus-within:ring-white/20 transition-all">
              <Search className="h-5 w-5 text-slate-400 shrink-0" />
              <input
                type="text"
                placeholder={lang === 'en' ? 'Search products, brands...' : 'उत्पाद या ब्रांड खोजें...'}
                value={searchQuery}
                onChange={handleSearch}
                className="border-none outline-none w-full text-base bg-transparent text-slate-900 ml-3 placeholder:text-slate-400"
              />
            </div>
            {/* Search Results Dropdown */}
            {searchResults.length > 0 && (
              <div className="absolute top-full mt-2 left-0 right-0 bg-white rounded-lg shadow-xl z-50 border border-slate-100 overflow-hidden text-left">
                {searchResults.slice(0, 5).map(p => (
                  <button key={p.id} onClick={() => { setSearchQuery(''); setSearchResults([]); navigate(`/product/${p.id}`); }}
                    className="w-full flex items-center gap-3 p-3 border-b border-slate-100 hover:bg-slate-50 transition-colors last:border-0"
                  >
                    <img src={p.image} alt="" className="w-10 h-10 rounded object-cover border border-slate-100" />
                    <div className="flex-1">
                      <p className="m-0 font-semibold text-slate-900 text-sm">{lang === 'en' ? p.nameEn : p.nameHi}</p>
                      <p className="m-0 text-xs text-slate-500">₹{p.price.toLocaleString('en-IN')} / {lang === 'en' ? p.unitEn : p.unitHi}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400 shrink-0 ml-auto" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <Button onClick={() => navigate('/catalogue')} variant="secondary" className="font-semibold h-12 bg-white text-[#083B8A] hover:bg-slate-50 w-full sm:w-auto px-6">
              <Package className="h-4 w-4 mr-2" /> {lang === 'en' ? 'Browse Products' : 'कैटलॉग देखें'}
            </Button>
            <Button onClick={() => navigate('/add-requirement')} className="font-bold h-12 bg-[#16A34A] hover:bg-[#15803d] text-white w-full sm:w-auto px-6 shadow-md border border-[#16A34A]">
              <PlusCircle className="h-4 w-4 mr-2" /> {lang === 'en' ? 'Add Requirement' : 'ज़रूरत बताएं'}
            </Button>
          </div>
        </div>
      </div>

      {/* ── Quick Access Cards ────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-2 md:gap-4 mb-8 overflow-x-auto pb-2 scrollbar-none">
        {[
          { icon: Box, labelEn: 'My Orders', labelHi: 'मेरे ऑर्डर', path: '/orders' },
          { icon: HelpCircle, labelEn: 'Help', labelHi: 'सहायता', path: '/help' },
        ].map(a => {
          const Icon = a.icon;
          return (
            <button key={a.path} onClick={() => navigate(a.path)}
              className="bg-white border border-slate-200 rounded-xl p-3 md:p-4 flex flex-col items-center gap-2 cursor-pointer transition-all hover:border-[#0B5ED7] hover:shadow-sm min-w-[70px]"
            >
              <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-[#0B5ED7] mb-1">
                <Icon size={20} strokeWidth={2.5} />
              </div>
              <span className="text-[11px] md:text-sm font-semibold text-slate-700 text-center leading-tight">
                {lang === 'en' ? a.labelEn : a.labelHi}
              </span>
            </button>
          )
        })}
      </div>

      {/* ── Order Intent Toggle (Preserved Business Logic) ────── */}
      <div className="mb-8">
        <h3 className="text-sm font-bold text-slate-800 mb-3 uppercase tracking-wide">
          {lang === 'en' ? 'Order Preference' : 'ऑर्डर प्राथमिकता'}
        </h3>
        <div className="grid grid-cols-2 gap-3">
          {[
            {
              v: 'now', icon: '⚡',
              labelEn: 'Order Now', labelHi: 'अभी ऑर्डर',
              subEn: 'Immediate dispatch', subHi: 'तुरंत भेजें',
            },
            {
              v: 'later', icon: '🕐',
              labelEn: 'Order for Later', labelHi: 'बाद के लिए',
              subEn: 'Schedule delivery', subHi: 'डिलीवरी शेड्यूल',
            },
          ].map(opt => {
            const active = orderType === opt.v;
            return (
              <button key={opt.v} onClick={() => { setOrderType(opt.v); navigate('/catalogue'); }}
                className={`p-3 md:p-4 rounded-xl text-left cursor-pointer transition-all duration-200 ease-in-out border ${
                  active 
                    ? 'bg-[#0B5ED7] border-[#0B5ED7] text-white shadow-sm hover:bg-[#0B5ED7] hover:border-[#0B5ED7] hover:text-white' 
                    : 'bg-white border-slate-200 text-slate-900 hover:bg-[#0B5ED7] hover:border-[#0B5ED7] hover:text-white'
                }`}
              >
                <div className="flex justify-between items-start mb-2">
                  <span className="text-2xl leading-none">{opt.icon}</span>
                  {active && (
                    <div className="w-4 h-4 rounded-full bg-white shadow-sm" />
                  )}
                </div>
                <div className={`font-bold text-sm md:text-base mb-0.5 transition-colors ${active ? 'text-white' : 'text-slate-900'}`}>
                  {lang === 'en' ? opt.labelEn : opt.labelHi}
                </div>
                <div className="text-xs text-slate-500">
                  {lang === 'en' ? opt.subEn : opt.subHi}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Browse Categories ────────────────────────────────── */}
      <div className="mb-8">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg md:text-xl font-bold text-slate-900">{t('categories')}</h2>
          <Button variant="link" onClick={() => navigate('/catalogue')} className="font-semibold text-[#0B5ED7] p-0 h-auto">
            {lang === 'en' ? 'View all' : 'सभी देखें'} <ArrowRight className="h-4 w-4 ml-1" />
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {categories.map((cat) => {
            const isExpanded = expandedCategory === cat.id;
            return (
              <div key={cat.id} 
                className={`rounded-xl overflow-hidden border transition-all ${isExpanded ? 'bg-white border-[#0B5ED7] shadow-sm' : 'bg-white border-slate-200'}`}
              >
                <button onClick={() => setExpandedCategory(isExpanded ? null : cat.id)}
                  className={`w-full p-4 flex items-center gap-3 text-left cursor-pointer transition-all duration-200 ease-in-out ${
                    isExpanded 
                      ? 'bg-[#0B5ED7] text-white hover:bg-[#0B5ED7] hover:text-white' 
                      : 'bg-transparent text-slate-900 hover:bg-[#0B5ED7] hover:text-white'
                  }`}
                >
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-xl transition-colors ${
                    isExpanded ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {cat.icon}
                  </div>
                  <div className="flex-1">
                    <div className="font-bold text-sm">
                      {lang === 'en' ? cat.nameEn : cat.nameHi}
                    </div>
                    <div className={`text-xs font-medium transition-colors ${
                      isExpanded ? 'text-white/80' : 'text-slate-500'
                    }`}>
                      {cat.subcategories.length} {lang === 'en' ? 'subcategories' : 'उपश्रेणी'}
                    </div>
                  </div>
                  <ChevronRight className={`h-5 w-5 shrink-0 transition-transform ${isExpanded ? 'rotate-90 text-white' : 'text-slate-400'}`} />
                </button>
                {isExpanded && (
                  <div className="border-t border-slate-100 p-3 flex flex-wrap gap-2.5 bg-slate-50/50">
                    {cat.subcategories.map(sub => (
                      <button key={sub.id} type="button"
                        onClick={(e) => { e.stopPropagation(); navigate(`/catalogue?cat=${cat.id}&sub=${sub.id}`); }}
                        className="min-h-[44px] px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-700 shadow-sm cursor-pointer transition-all hover:border-[#0B5ED7] hover:text-[#0B5ED7] hover:shadow active:scale-95"
                      >
                        {lang === 'en' ? sub.nameEn : sub.nameHi}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Popular Product ──────────────────────────────────── */}
      {popularProduct && (
        <div>
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg md:text-xl font-bold text-slate-900">{t('popularProducts')}</h2>
            <Button variant="link" onClick={() => navigate('/catalogue')} className="font-semibold text-[#0B5ED7] p-0 h-auto">
              {lang === 'en' ? 'View all' : 'सभी देखें'} <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
          {/* Ranked by unique customers system-wide (COUNT DISTINCT userId), computed
              on the backend — exactly one product, never a list. */}
          <div className="max-w-xs">
            <ProductCard product={popularProduct} onClick={() => navigate(`/product/${popularProduct.id}`)} />
          </div>
          <p className="text-xs text-slate-400 font-medium mt-2">
            {lang === 'en'
              ? `Ordered by ${popularProduct.uniqueUserCount} customer${popularProduct.uniqueUserCount === 1 ? '' : 's'}`
              : `${popularProduct.uniqueUserCount} ग्राहकों द्वारा ऑर्डर किया गया`}
          </p>
        </div>
      )}
    </div>
  );
}
