import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { takePrefetched } from '../lib/prefetch';
import {
  Search, ChevronRight, PlusCircle, Package, ArrowRight,
  Zap, ClipboardList, MessageSquareText, FileCheck2, Truck,
  Star, BookOpen, ShieldCheck, Settings, Clock
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import SectionHeader from '../components/ui/SectionHeader';
import { getRecentlyViewedIds } from '../lib/recentlyViewed';
import { useLang } from '../lib/i18n';

const HOME_POPULAR_LIMIT = 4;

export default function Home() {
  const { t, tf } = useLang();
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [popularProducts, setPopularProducts] = useState([]);
  // Read once per Home mount — Home unmounts/remounts on navigation away and
  // back, which is when this should reflect anything viewed in between.
  const [recentlyViewedIds] = useState(getRecentlyViewedIds);
  const [morePopularAvailable, setMorePopularAvailable] = useState(false);
  const [expandedCategory, setExpandedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [heroStep, setHeroStep] = useState(0);
  const [howVisible, setHowVisible] = useState(false);
  const searchRef = useRef(null);
  const howRef = useRef(null);

  // Cycles the hero's order-journey card through its 3 stages on a timer, so
  // the hero shows the actual confirm → dispatch → deliver flow happening
  // rather than a static checklist. Skipped under prefers-reduced-motion.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setHeroStep((s) => (s + 1) % 3), 2200);
    return () => clearInterval(id);
  }, []);

  // Reveals the How It Works steps once, when the section scrolls into view,
  // instead of replaying every time it crosses the viewport edge. Re-runs
  // when `loading` flips to false — on mount, Home still shows the loading
  // spinner, so howRef.current is null and there's nothing to observe yet.
  useEffect(() => {
    if (loading) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setHowVisible(true);
      return;
    }
    const el = howRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHowVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading]);

  // Close the results dropdown on an outside click/tap — it otherwise stays
  // open until the next keystroke or a result is picked.
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchResults([]);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    async function loadData() {
      // allSettled, not all: these are three independent data sources. A failure
      // in one (e.g. /products/popular erroring) must not prevent the other two
      // from rendering — each section degrades to its own empty state on its own.
      const [catsResult, prodsResult, popularResult] = await Promise.allSettled([
        takePrefetched('/categories'),
        // GET /products defaults to a 10-item page — this page needs the full
        // catalogue in memory for its own search box (filters client-side).
        takePrefetched('/products?pageSize=1000'),
        // Fetch one past the Home cap (4) so we can tell whether there's a
        // 5th+ ranked product without a separate count call — that's what
        // decides whether "View all" goes to the popular-products page or
        // straight to the catalogue.
        takePrefetched(`/products/popular-list?limit=${HOME_POPULAR_LIMIT + 1}`)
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

  // Derived from the full catalogue already loaded for this page's own
  // search box (see loadData above) — no extra request, and a since-deleted
  // or now-unavailable product simply won't be in `products` to match against.
  // Order follows recentlyViewedIds (most recent first), not `products`' own order.
  const recentlyViewed = useMemo(() => {
    if (!recentlyViewedIds.length || !products.length) return [];
    const byId = new Map(products.map(p => [p.id, p]));
    return recentlyViewedIds.map(id => byId.get(id)).filter(Boolean);
  }, [recentlyViewedIds, products]);

  const handleSearch = (e) => {
    const q = e.target.value;
    setSearchQuery(q);
    if (q.trim().length > 1) {
      setSearchResults(products.filter(p =>
        `${p.nameEn} ${p.nameHi || ''}`.toLowerCase().includes(q.toLowerCase())
      ));
    } else {
      setSearchResults([]);
    }
  };

  const howItWorks = [
    { icon: Search, label: 'Browse', desc: 'Search or browse categories' },
    { icon: PlusCircle, label: 'Add to Cart', desc: 'Add items to your requirement' },
    { icon: ClipboardList, label: 'Review', desc: 'Check quantities and details' },
    { icon: FileCheck2, label: 'Confirm', desc: 'Choose payment and place order' },
    { icon: Truck, label: 'Track', desc: 'Follow delivery in My Orders' },
  ];

  if (loading) {
    // Spinning gear — same visual language as an auto-parts catalogue —
    // instead of plain "Loading..." text.
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24">
        <Settings className="h-10 w-10 text-primary animate-[spin_2.5s_linear_infinite]" />
        <p className="text-sm font-medium text-slate-500">{t('Loading...')}</p>
      </div>
    );
  }

  return (
    <div className="animate-in pb-16">

      {/* ── Hero Section ─────────────────────────────────────── */}
      <div className="bg-linear-to-br from-primary to-primary-glow rounded-2xl p-6 md:p-12 mb-8 shadow-lg relative">
        {/* Clipped to the hero's own rounded corners in its own layer — the
            hero itself must NOT be overflow-hidden, or it also clips the
            search results dropdown below (a sibling descendant), cutting it
            off instead of letting it float over whatever's beneath. */}
        <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3" />
        </div>

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-[1.2fr_0.8fr] gap-8 items-center">
          {/* Left: value proposition + search + CTAs */}
          <div className="text-center md:text-left">
            <h1 className="text-white text-3xl md:text-4xl font-bold mb-2 leading-tight md:leading-10">
              {t('Bulk sourcing, made simple')}
            </h1>
            <p className="text-white/80 text-sm md:text-base mb-6 max-w-md mx-auto md:mx-0">
              {t('Order from the catalogue or tell us what you need — any product, any service, delivered anywhere.')}
            </p>

            {/* Search Bar */}
            <div className="relative mb-6" ref={searchRef}>
              <div className="flex items-center bg-white rounded-lg px-4 py-3 shadow-md focus-within:ring-4 focus-within:ring-white/20 transition-all">
                <Search className="h-5 w-5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  placeholder={t('Search products, brands...')}
                  value={searchQuery}
                  onChange={handleSearch}
                  className="border-none outline-hidden w-full text-base bg-transparent text-slate-900 ml-3 placeholder:text-slate-400"
                />
              </div>
              {/* Search Results Dropdown — just names, no image/price/arrow,
                  capped to ~3 rows so it stays inside the hero box, scrolls
                  for more instead of growing past it. */}
              {searchResults.length > 0 && (
                <div className="absolute top-full mt-2 left-0 right-0 bg-white rounded-lg shadow-xl z-50 border border-slate-100 max-h-24 overflow-y-auto text-left">
                  {searchResults.slice(0, 5).map(p => (
                    <button key={p.id} onClick={() => { setSearchQuery(''); setSearchResults([]); navigate(`/product/${p.id}`); }}
                      className="w-full text-left px-4 py-3 border-b border-slate-100 hover:bg-slate-50 transition-colors last:border-0"
                    >
                      <p className="m-0 font-semibold text-slate-900 text-sm">{tf(p, 'name')}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Browse — order type (Order Now / Schedule for Later) is chosen
                at checkout now, not before browsing, so this is a single CTA. */}
            <div className="flex flex-col sm:flex-row gap-3 mb-4">
              <button
                onClick={() => navigate('/catalogue')}
                className="h-12 px-6 rounded-lg shadow-md border border-white/20 bg-white text-primary-hover font-semibold text-sm flex items-center justify-center gap-2 hover:bg-white/90 transition-colors w-full sm:w-auto"
              >
                <Zap className="h-4 w-4" /> {t('Browse Catalogue')}
              </button>
            </div>
          </div>

          {/* Right: meaningful icon-built visual — no stock imagery exists in this
              project (only lucide icons + Unsplash product photos), so the hero's
              visual is composed from the same icon set used everywhere else,
              depicting the actual order → dispatch → delivery journey. */}
          <div className="hidden md:flex justify-center">
            <div className="bg-white/10 backdrop-blur-xs border border-white/20 rounded-2xl p-6 w-full max-w-xs">
              <div className="flex items-center gap-3 mb-4 pb-4 border-b border-white/15">
                <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center">
                  <Package className="h-5 w-5 text-white" />
                </div>
                <div>
                  <p className="m-0 text-white font-bold text-sm">{t('Your Order')}</p>
                  <p className="m-0 text-white/60 text-xs">{t('Tracked end to end')}</p>
                </div>
              </div>
              <div>
                {[
                  { icon: FileCheck2, textEn: 'Order confirmed' },
                  { icon: Truck, textEn: 'Out for delivery' },
                  { icon: ShieldCheck, textEn: 'Delivered safely' },
                ].map((s, i, arr) => {
                  const Icon = s.icon;
                  const reached = i <= heroStep;
                  const isActive = i === heroStep;
                  return (
                    <div key={i}>
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all duration-500 ${
                          reached ? 'bg-white text-primary-hover' : 'bg-white/15 text-white'
                        } ${isActive ? 'ring-4 ring-white/30 scale-110' : 'scale-100'}`}>
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className={`text-sm font-medium transition-colors duration-500 ${reached ? 'text-white' : 'text-white/50'}`}>
                          {t(s.textEn)}
                        </span>
                      </div>
                      {i < arr.length - 1 && (
                        <div className="ml-4 w-0.5 h-4 bg-white/15 overflow-hidden">
                          <div className={`w-full h-full bg-white origin-top transition-transform duration-700 ${i < heroStep ? 'scale-y-100' : 'scale-y-0'}`} />
                        </div>
                      )}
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
        <h2 className="text-lg md:text-xl font-bold text-slate-900 mb-4">
          {t('How It Works')}
        </h2>
        <div
          ref={howRef}
          className="flex items-start overflow-x-auto md:overflow-visible [&::-webkit-scrollbar]:hidden -mx-4 px-4 md:mx-0 md:px-0"
          style={{ scrollbarWidth: 'none' }}
        >
          {howItWorks.map((step, i) => (
            <div key={i} className="flex items-start shrink-0 md:flex-1">
              <div
                className={`flex flex-col items-center text-center gap-1 w-[100px] sm:w-[120px] md:w-auto shrink-0 transition-all duration-500 ${
                  howVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
                }`}
                style={{ transitionDelay: `${i * 120}ms` }}
              >
                <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-500 text-[11px] font-bold flex items-center justify-center">
                  {i + 1}
                </div>
                <div className="font-bold text-slate-900 text-xs sm:text-sm leading-tight sm:leading-5 mt-1">
                  {t(step.label)}
                </div>
                <div className="text-[10px] sm:text-xs text-slate-400 leading-snug sm:leading-4">
                  {t(step.desc)}
                </div>
              </div>
              {i < howItWorks.length - 1 && (
                <div className="w-6 md:flex-1 h-px bg-slate-200 mt-3 shrink-0 overflow-hidden">
                  <div
                    className={`h-full bg-primary origin-left transition-transform duration-500 ${howVisible ? 'scale-x-100' : 'scale-x-0'}`}
                    style={{ transitionDelay: `${i * 120 + 200}ms` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* ── Browse Categories ────────────────────────────────── */}
      <div className="mb-8">
        <SectionHeader title={t('Categories')} action={t('View all')} onAction={() => navigate('/catalogue')} />

        {/* Single-column list, not a 2-col grid — a CSS grid forces every
            cell in a row to share the same height, so expanding one
            category's subcategories distorted its row sibling too. A list
            makes each category's own row fully independent. */}
        <div className="flex flex-col gap-3">
          {categories.map((cat) => {
            const isExpanded = expandedCategory === cat.id;
            return (
              <div key={cat.id}
                className={`rounded-xl overflow-hidden border transition-all ${isExpanded ? 'bg-white border-primary shadow-xs' : 'bg-white border-slate-200'}`}
              >
                <button onClick={() => setExpandedCategory(isExpanded ? null : cat.id)}
                  aria-expanded={isExpanded}
                  className={`w-full p-4 flex items-center gap-3 text-left cursor-pointer transition-all duration-200 ease-in-out ${
                    isExpanded
                      ? 'bg-primary text-white hover:bg-primary hover:text-white'
                      : 'bg-transparent text-slate-900 hover:bg-primary hover:text-white'
                  }`}
                >
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-xl transition-colors ${
                    isExpanded ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {cat.icon}
                  </div>
                  <div className="flex-1">
                    <div className="font-bold text-sm">
                      {tf(cat, 'name')}
                    </div>
                    <div className={`text-xs font-medium transition-colors ${
                      isExpanded ? 'text-white/80' : 'text-slate-500'
                    }`}>
                      {cat.subcategories.length} {t('subcategories')}
                    </div>
                  </div>
                  <ChevronRight className={`h-5 w-5 shrink-0 transition-transform ${isExpanded ? 'rotate-90 text-white' : 'text-slate-400'}`} />
                </button>
                {/* Always rendered (not conditional) so the row animates its own
                    height via the CSS grid-rows 0fr→1fr trick instead of the
                    subcategories popping in/out instantly. */}
                <div className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${isExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                  <div className="overflow-hidden">
                    <div className="border-t border-slate-100 p-3 flex flex-wrap gap-2.5 bg-slate-50/50">
                      {cat.subcategories.map(sub => (
                        <button key={sub.id} type="button"
                          onClick={(e) => { e.stopPropagation(); navigate(`/catalogue?cat=${cat.slug}&sub=${sub.slug}`); }}
                          className="min-h-[44px] px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-700 shadow-xs cursor-pointer transition-all hover:border-primary hover:text-primary hover:shadow-sm active:scale-95"
                        >
                          {tf(sub, 'name')}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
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
          list. Layout: a single clickable list, one row per product — no
          Add to Cart/quantity-stepper interaction here (that's what the
          catalogue and product page are for); each row is a "View Product"
          link into ProductDetails. A prior grid/card layout here broke at
          1-2 items (fixed-width ProductCard beside a variable-height
          "Ordered by" caption, misaligned whenever the card grew a stepper). */}
      {popularProducts.length > 0 && (
        <div className="mb-8">
          <SectionHeader
            title={t('Popular Products')}
            icon={Star} iconFill
            action={t('View all')}
            onAction={() => navigate(morePopularAvailable ? '/popular-products' : '/catalogue')}
          />
          <div className="w-full bg-linear-to-br from-[#FFFBEB] to-white border border-amber-200 rounded-2xl p-2 md:p-3">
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
                      {tf(p, 'name')}
                    </p>
                    <p className="m-0 text-sm text-slate-600">
                      ₹{p.price.toLocaleString('en-IN')} <span className="text-slate-400">/ {tf(p, 'unit')}</span>
                    </p>
                    <p className="m-0 text-xs text-slate-500 font-medium mt-0.5">
                      {`Ordered by ${p.uniqueUserCount} customer${p.uniqueUserCount === 1 ? '' : 's'}`}
                    </p>
                  </div>
                  <span className="hidden sm:flex items-center gap-1 shrink-0 font-semibold text-sm text-primary">
                    {t('View Product')} <ChevronRight className="h-4 w-4" />
                  </span>
                  <ChevronRight className="h-5 w-5 text-slate-400 shrink-0 sm:hidden" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Recently Viewed (issue #104) ──────────────────────────────
          Ids come from this browser's own localStorage (src/lib/recentlyViewed.js),
          product data from the catalogue already loaded above — no ranking, no
          server involvement, just "what you looked at, most recent first". */}
      {recentlyViewed.length > 0 && (
        <div className="mb-8">
          <SectionHeader
            title={t('Recently Viewed')}
            icon={Clock}
            iconBgClass="bg-slate-100" iconColorClass="text-slate-600"
          />
          <div className="w-full bg-white border border-slate-200 rounded-2xl p-2 md:p-3">
            <div className="flex flex-col divide-y divide-slate-100">
              {recentlyViewed.map(p => (
                <button
                  key={p.id}
                  onClick={() => navigate(`/product/${p.id}`)}
                  className="w-full flex items-center gap-3 md:gap-4 p-3 text-left hover:bg-slate-50 rounded-xl transition-colors"
                >
                  <img
                    src={p.image}
                    alt=""
                    className="w-14 h-14 md:w-16 md:h-16 rounded-lg object-cover border border-slate-100 bg-white mix-blend-multiply shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="m-0 font-bold text-slate-900 text-sm md:text-base line-clamp-1">
                      {tf(p, 'name')}
                    </p>
                    <p className="m-0 text-sm text-slate-600">
                      ₹{p.price.toLocaleString('en-IN')} <span className="text-slate-400">/ {tf(p, 'unit')}</span>
                    </p>
                  </div>
                  <span className="hidden sm:flex items-center gap-1 shrink-0 font-semibold text-sm text-primary">
                    {t('View Product')} <ChevronRight className="h-4 w-4" />
                  </span>
                  <ChevronRight className="h-5 w-5 text-slate-400 shrink-0 sm:hidden" />
                </button>
              ))}
            </div>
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
          <div className="w-16 h-16 rounded-2xl bg-primary-tint flex items-center justify-center text-primary shrink-0">
            <MessageSquareText size={28} strokeWidth={2} />
          </div>
          <div className="flex-1 text-center md:text-left">
            <h2 className="text-lg md:text-xl font-bold text-slate-900 mb-1">
              {t('Need Something Custom?')}
            </h2>
            <p className="text-sm text-slate-500 max-w-xl">
              {t("Can't find it in the catalogue? Describe what you need and, if it isn't priced yet, our team will send you a quotation to accept before you pay.")}
            </p>
          </div>
          <Button onClick={() => navigate('/add-requirement')} className="font-bold h-12 bg-cta hover:bg-cta-hover text-cta-foreground px-6 shrink-0 w-full md:w-auto">
            {t('Submit Your Suggestion')} <ArrowRight className="h-4 w-4 ml-2" />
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
              {t('New here? Read the User Guide')}
            </div>
            <div className="text-white/60 text-xs md:text-sm">
              {t('Ordering, custom requirements, order statuses and more')}
            </div>
          </div>
          <ArrowRight className="h-5 w-5 text-white/60 shrink-0" />
        </button>
      </div>
    </div>
  );
}
