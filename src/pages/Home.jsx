import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import { apiFetch } from '../lib/api';
import {
  Search, ChevronRight, ChevronLeft, PlusCircle, Package, ArrowRight,
  Zap, Clock3, ClipboardList, MessageSquareText, FileCheck2, Truck,
  Star, BookOpen, ShieldCheck
} from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';
import { Button } from '../components/ui/Button';

const HOME_POPULAR_LIMIT = 4;

export default function Home() {
  const { lang, t } = useLang();
  const navigate = useNavigate();
  const { orderType, setOrderType } = useCart();

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [popularProducts, setPopularProducts] = useState([]);
  const [morePopularAvailable, setMorePopularAvailable] = useState(false);
  const [expandedCategory, setExpandedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const howItWorksRef = useRef(null);

  // Below md the 5 steps scroll horizontally instead of wrapping (a 3-col grid
  // there orphans step 5 alone on its own row) — these arrows just nudge that
  // scroll by roughly one card; irrelevant at md+ where all 5 fit one row.
  const scrollHowItWorks = (direction) => {
    const el = howItWorksRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth * 0.7, behavior: 'smooth' });
  };

  useEffect(() => {
    async function loadData() {
      // allSettled, not all: these are three independent data sources. A failure
      // in one (e.g. /products/popular erroring) must not prevent the other two
      // from rendering — each section degrades to its own empty state on its own.
      const [catsResult, prodsResult, popularResult] = await Promise.allSettled([
        apiFetch('/categories'),
        // GET /products defaults to a 10-item page — this page needs the full
        // catalogue in memory for its own search box (filters client-side).
        apiFetch('/products?pageSize=1000'),
        // Fetch one past the Home cap (4) so we can tell whether there's a
        // 5th+ ranked product without a separate count call — that's what
        // decides whether "View all" goes to the popular-products page or
        // straight to the catalogue.
        apiFetch(`/products/popular-list?limit=${HOME_POPULAR_LIMIT + 1}`)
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

      // Backend computes this ranking (COUNT DISTINCT userId across eligible
      // orders, system-wide) — never derived from the products list on the client.
      if (popularResult.status === 'fulfilled') {
        const list = popularResult.value.products || [];
        setMorePopularAvailable(list.length > HOME_POPULAR_LIMIT);
        setPopularProducts(list.slice(0, HOME_POPULAR_LIMIT));
      } else {
        console.error('Failed to load popular products:', popularResult.reason);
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

  // Order-type selection now lives inside the hero itself, as the "Browse" CTA —
  // it used to be a full standalone section below whose only two actions were
  // "set orderType, then navigate to /catalogue", identical to what the hero's
  // Browse button already did. Folding it in removes a duplicated section
  // without dropping the underlying orderType/navigate behavior.
  const goBrowse = (type) => {
    setOrderType(type);
    navigate('/catalogue');
  };

  const howItWorks = [
    { icon: Search, labelEn: 'Browse', labelHi: 'खोजें', descEn: 'Search or browse categories', descHi: 'श्रेणियों में खोजें' },
    { icon: PlusCircle, labelEn: 'Add to Cart', labelHi: 'कार्ट में जोड़ें', descEn: 'Add items to your requirement', descHi: 'अपनी ज़रूरत में जोड़ें' },
    { icon: ClipboardList, labelEn: 'Review', labelHi: 'समीक्षा करें', descEn: 'Check quantities and details', descHi: 'मात्रा और विवरण जांचें' },
    { icon: FileCheck2, labelEn: 'Confirm', labelHi: 'पक्का करें', descEn: 'Choose payment and place order', descHi: 'भुगतान चुनें और ऑर्डर करें' },
    { icon: Truck, labelEn: 'Track', labelHi: 'ट्रैक करें', descEn: 'Follow delivery in My Orders', descHi: 'मेरे ऑर्डर में ट्रैक करें' },
  ];

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading...</div>;
  }

  return (
    <div className="animate-in pb-16">

      {/* ── Hero Section ─────────────────────────────────────── */}
      <div className="bg-gradient-to-br from-[#0B5ED7] to-[#083B8A] rounded-2xl p-6 md:p-12 mb-8 shadow-lg relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3 pointer-events-none" />

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-[1.2fr_0.8fr] gap-8 items-center">
          {/* Left: value proposition + search + CTAs */}
          <div className="text-center md:text-left">
            <h1 className="text-white text-3xl md:text-4xl font-bold mb-2 leading-tight">
              {lang === 'en' ? 'Bulk sourcing, made simple' : 'थोक खरीद, आसान तरीके से'}
            </h1>
            <p className="text-white/80 text-sm md:text-base mb-6 max-w-md mx-auto md:mx-0">
              {lang === 'en'
                ? 'Order from our catalogue or tell us what you need — delivered across rural and semi-urban India.'
                : 'हमारे कैटलॉग से ऑर्डर करें या अपनी ज़रूरत बताएं — ग्रामीण और अर्ध-शहरी भारत में डिलीवरी।'}
            </p>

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

            {/* Browse (with order-timing choice folded in) */}
            <div className="flex flex-col sm:flex-row gap-3 mb-4">
              <div className="flex rounded-lg overflow-hidden shadow-md border border-white/20 w-full sm:w-auto" role="group" aria-label={lang === 'en' ? 'Browse products' : 'उत्पाद देखें'}>
                <button
                  onClick={() => goBrowse('now')}
                  className={`flex-1 sm:flex-none h-12 px-5 font-semibold text-sm transition-colors flex items-center justify-center gap-2 ${orderType === 'now' ? 'bg-white text-[#083B8A]' : 'bg-white/10 text-white hover:bg-white/20'}`}
                >
                  <Zap className="h-4 w-4" /> {lang === 'en' ? 'Order Now' : 'अभी ऑर्डर'}
                </button>
                <button
                  onClick={() => goBrowse('later')}
                  className={`flex-1 sm:flex-none h-12 px-5 font-semibold text-sm transition-colors flex items-center justify-center gap-2 border-l border-white/20 ${orderType === 'later' ? 'bg-white text-[#083B8A]' : 'bg-white/10 text-white hover:bg-white/20'}`}
                >
                  <Clock3 className="h-4 w-4" /> {lang === 'en' ? 'Order for Later' : 'बाद के लिए'}
                </button>
              </div>
            </div>
          </div>

          {/* Right: meaningful icon-built visual — no stock imagery exists in this
              project (only lucide icons + Unsplash product photos), so the hero's
              visual is composed from the same icon set used everywhere else,
              depicting the actual order → dispatch → delivery journey. */}
          <div className="hidden md:flex justify-center">
            <div className="bg-white/10 backdrop-blur-sm border border-white/20 rounded-2xl p-6 w-full max-w-xs">
              <div className="flex items-center gap-3 mb-4 pb-4 border-b border-white/15">
                <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center">
                  <Package className="h-5 w-5 text-white" />
                </div>
                <div>
                  <p className="m-0 text-white font-bold text-sm">{lang === 'en' ? 'Your Order' : 'आपका ऑर्डर'}</p>
                  <p className="m-0 text-white/60 text-xs">{lang === 'en' ? 'Tracked end to end' : 'शुरू से अंत तक ट्रैक'}</p>
                </div>
              </div>
              <div className="space-y-3">
                {[
                  { icon: FileCheck2, textEn: 'Order confirmed', textHi: 'ऑर्डर पक्का हुआ' },
                  { icon: Truck, textEn: 'Out for delivery', textHi: 'डिलीवरी के लिए निकला' },
                  { icon: ShieldCheck, textEn: 'Delivered safely', textHi: 'सुरक्षित डिलीवर हुआ' },
                ].map((s, i) => {
                  const Icon = s.icon;
                  return (
                    <div key={i} className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                        <Icon className="h-4 w-4 text-white" />
                      </div>
                      <span className="text-white/90 text-sm font-medium">{lang === 'en' ? s.textEn : s.textHi}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── How It Works ──────────────────────────────────────── */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg md:text-xl font-bold text-slate-900">
            {lang === 'en' ? 'How It Works' : 'यह कैसे काम करता है'}
          </h2>
          {/* Only below md: at md+ the grid fits all 5 steps in one row, no scrolling needed */}
          <div className="flex gap-2 md:hidden">
            <button
              type="button"
              onClick={() => scrollHowItWorks(-1)}
              aria-label={lang === 'en' ? 'Scroll left' : 'बाएं स्क्रॉल करें'}
              className="w-8 h-8 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-500 transition-colors hover:border-[#0B5ED7] hover:text-[#0B5ED7]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollHowItWorks(1)}
              aria-label={lang === 'en' ? 'Scroll right' : 'दाएं स्क्रॉल करें'}
              className="w-8 h-8 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-500 transition-colors hover:border-[#0B5ED7] hover:text-[#0B5ED7]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div
          ref={howItWorksRef}
          className="flex md:grid md:grid-cols-5 gap-3 overflow-x-auto md:overflow-visible snap-x snap-mandatory [&::-webkit-scrollbar]:hidden -mx-4 px-4 md:mx-0 md:px-0"
          style={{ scrollbarWidth: 'none' }}
        >
          {howItWorks.map((step, i) => {
            const Icon = step.icon;
            return (
              <div key={i} className="shrink-0 w-[150px] sm:w-[190px] md:w-auto snap-start bg-white border border-slate-200 rounded-xl p-4 flex flex-col items-center text-center gap-2 relative">
                <span className="absolute top-2 right-2 text-[10px] font-bold text-slate-300">{i + 1}</span>
                <div className="w-11 h-11 rounded-full bg-[#EFF6FF] flex items-center justify-center text-[#0B5ED7]">
                  <Icon size={20} strokeWidth={2.25} />
                </div>
                <div className="font-bold text-slate-900 text-sm">
                  {lang === 'en' ? step.labelEn : step.labelHi}
                </div>
                <div className="text-xs text-slate-500 leading-snug">
                  {lang === 'en' ? step.descEn : step.descHi}
                </div>
              </div>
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
                  aria-expanded={isExpanded}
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

      {/* ── Popular Products (presentation only — ranking untouched) ──────
          Backend query in getPopularProducts (backend/controllers/productController.js)
          is the sole source of truth: up to HOME_POPULAR_LIMIT products,
          ranked by COUNT DISTINCT userId system-wide, most-popular first.
          Nothing here changes that ranking or falls back to a client-side
          list. Layout: 1-2 items stack as a vertical list (a grid with a
          single item used to leave a large empty gap beside it — this
          avoids that instead of just hiding it); 3-4 items form a grid. */}
      {popularProducts.length > 0 && (
        <div className="mb-8">
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center text-amber-600">
                <Star size={16} strokeWidth={2.5} fill="currentColor" />
              </div>
              <h2 className="text-lg md:text-xl font-bold text-slate-900">{t('popularProducts')}</h2>
            </div>
            <Button
              variant="link"
              onClick={() => navigate(morePopularAvailable ? '/popular-products' : '/catalogue')}
              className="font-semibold text-[#0B5ED7] p-0 h-auto"
            >
              {lang === 'en' ? 'View all' : 'सभी देखें'} <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
          <div className="w-full bg-gradient-to-br from-[#FFFBEB] to-white border border-amber-200 rounded-2xl p-4 md:p-6">
            {popularProducts.length <= 2 ? (
              <div className="flex flex-col gap-4">
                {popularProducts.map(p => (
                  <div key={p.id} className="flex flex-col sm:flex-row sm:items-end gap-3">
                    <div className="w-full max-w-[220px] sm:max-w-[240px]">
                      <ProductCard product={p} onClick={() => navigate(`/product/${p.id}`)} />
                    </div>
                    <p className="text-xs text-slate-500 font-medium">
                      {lang === 'en'
                        ? `Ordered by ${p.uniqueUserCount} customer${p.uniqueUserCount === 1 ? '' : 's'}`
                        : `${p.uniqueUserCount} ग्राहकों द्वारा ऑर्डर किया गया`}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
                {popularProducts.map(p => (
                  <div key={p.id} className="flex flex-col gap-2">
                    <ProductCard product={p} onClick={() => navigate(`/product/${p.id}`)} />
                    <p className="text-xs text-slate-500 font-medium text-center">
                      {lang === 'en'
                        ? `${p.uniqueUserCount} customer${p.uniqueUserCount === 1 ? '' : 's'}`
                        : `${p.uniqueUserCount} ग्राहक`}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Need Something Custom? ──────────────────────────────
          Mirrors the real quotation flow (orderController.js / quotationController.js):
          an order made only of unpriced custom items goes to paymentStatus
          'Pending Quotation'; our team responds with a Quotation ('Provided');
          you Accept (order becomes 'Payment Due', ready to pay) or Reject
          (team can revise and send a new one). No step here is invented. */}
      <div className="mb-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 md:p-8 flex flex-col md:flex-row items-center gap-6">
          <div className="w-16 h-16 rounded-2xl bg-[#EFF6FF] flex items-center justify-center text-[#0B5ED7] shrink-0">
            <MessageSquareText size={28} strokeWidth={2} />
          </div>
          <div className="flex-1 text-center md:text-left">
            <h2 className="text-lg md:text-xl font-bold text-slate-900 mb-1">
              {lang === 'en' ? 'Need Something Custom?' : 'कुछ खास चाहिए?'}
            </h2>
            <p className="text-sm text-slate-500 max-w-xl">
              {lang === 'en'
                ? "Can't find it in the catalogue? Describe what you need and, if it isn't priced yet, our team will send you a quotation to accept before you pay."
                : 'कैटलॉग में नहीं मिला? अपनी ज़रूरत बताएं — अगर कीमत तय नहीं है, तो हमारी टीम कोटेशन भेजेगी जिसे आप भुगतान से पहले स्वीकार कर सकते हैं।'}
            </p>
          </div>
          <Button onClick={() => navigate('/add-requirement')} className="font-bold h-12 bg-[#0B5ED7] hover:bg-[#083B8A] text-white px-6 shrink-0 w-full md:w-auto">
            {t('customRequirement')} <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        </div>
      </div>

      {/* ── User Guide — single, non-duplicated entry point ────── */}
      <div>
        <button
          onClick={() => navigate('/user-guide')}
          className="w-full bg-slate-900 hover:bg-slate-800 transition-colors rounded-2xl p-5 md:p-6 flex items-center gap-4 text-left"
        >
          <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center text-white shrink-0">
            <BookOpen size={20} strokeWidth={2} />
          </div>
          <div className="flex-1">
            <div className="text-white font-bold text-sm md:text-base">
              {lang === 'en' ? 'New here? Read the User Guide' : 'नए हैं? यूज़र गाइड पढ़ें'}
            </div>
            <div className="text-white/60 text-xs md:text-sm">
              {lang === 'en' ? 'Ordering, custom requirements, order statuses and more' : 'ऑर्डर करना, कस्टम ज़रूरतें, ऑर्डर स्थिति और अधिक'}
            </div>
          </div>
          <ArrowRight className="h-5 w-5 text-white/60 shrink-0" />
        </button>
      </div>
    </div>
  );
}
