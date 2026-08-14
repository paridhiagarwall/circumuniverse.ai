import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import { categories, products } from '../data/demo';
import { Search, ChevronRight, PlusCircle, Package, Zap, Clock, X, ArrowRight } from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';
import { Button } from '../components/ui/Button';

const CATEGORY_COLORS = [
  { bg: 'bg-orange-50', border: 'border-orange-200', icon: '🌾' },
  { bg: 'bg-green-50', border: 'border-green-200', icon: '🔩' },
  { bg: 'bg-blue-50', border: 'border-blue-200', icon: '🚜' },
  { bg: 'bg-purple-50', border: 'border-purple-200', icon: '🏗️' },
  { bg: 'bg-yellow-50', border: 'border-yellow-200', icon: '⚡' },
  { bg: 'bg-teal-50', border: 'border-teal-200', icon: '🔧' },
];

export default function Home() {
  const { lang, t } = useLang();
  const navigate = useNavigate();
  const { orderType, setOrderType } = useCart();

  const [expandedCategory, setExpandedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);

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

  const featuredProducts = products.filter(p => p.inStock).slice(0, 6);

  return (
    <div className="animate-in fade-in duration-500 pb-16">

      {/* ── Hero Banner ─────────────────────────────────────── */}
      <div className="bg-primary rounded-xl p-10 md:p-14 mb-6 relative overflow-hidden">
        {/* Decorative circles */}
        <div className="absolute -top-10 -right-10 w-[200px] h-[200px] rounded-full bg-orange-500/10 pointer-events-none" />
        <div className="absolute -bottom-16 right-16 w-[150px] h-[150px] rounded-full bg-orange-500/5 pointer-events-none" />

        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 bg-orange-500/20 border border-orange-500/40 px-3 py-1 rounded-full mb-4">
            <span className="w-1.5 h-1.5 bg-orange-500 rounded-full inline-block" />
            <span className="text-xs font-bold text-orange-500 tracking-wider">
              {lang === 'en' ? '🇮🇳 INDIA\'S B2B SOURCING PLATFORM' : '🇮🇳 भारत का B2B सोर्सिंग प्लेटफ़ॉर्म'}
            </span>
          </div>
          <h1 className="text-white text-3xl md:text-5xl font-extrabold mb-3 leading-tight tracking-tight">
            {lang === 'en' ? 'Everything Your Business Needs, Sourced Directly' : 'आपके व्यवसाय की हर ज़रूरत, सीधे मंगाएं'}
          </h1>
          <p className="text-white/70 text-base md:text-lg mb-6 max-w-xl leading-relaxed">
            {lang === 'en'
              ? 'Order from our catalogue or tell us what you need — we source it at the best price.'
              : 'कैटलॉग से ऑर्डर करें या बताएं क्या चाहिए — हम सबसे अच्छे दाम पर दिलाते हैं।'}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => navigate('/catalogue')} variant="secondary" className="font-bold rounded-sm px-6 h-12">
              <Package className="h-4 w-4 mr-2" /> {lang === 'en' ? 'Browse Catalogue' : 'कैटलॉग देखें'}
            </Button>
            <Button onClick={() => navigate('/add-requirement')} variant="outline" className="bg-white/10 text-white border-white/20 hover:bg-white/20 font-bold rounded-sm px-6 h-12">
              <PlusCircle className="h-4 w-4 mr-2" /> {lang === 'en' ? 'Custom Request' : 'अपनी ज़रूरत बताएं'}
            </Button>
          </div>
        </div>
      </div>

      {/* ── Search Bar ──────────────────────────────────────── */}
      <div className="relative mb-8">
        <div className="flex items-center bg-card border border-border rounded-md px-4 py-3 shadow-sm focus-within:ring-2 focus-within:ring-ring focus-within:border-input transition-all">
          <Search className="h-5 w-5 text-primary shrink-0" />
          <input
            type="text"
            placeholder={t('search')}
            value={searchQuery}
            onChange={handleSearch}
            className="border-none outline-none w-full text-base bg-transparent text-foreground ml-3 placeholder:text-muted-foreground"
          />
          {searchQuery && (
            <Button variant="ghost" size="icon" className="h-6 w-6 rounded-full shrink-0 text-muted-foreground hover:text-foreground" onClick={() => { setSearchQuery(''); setSearchResults([]); }}>
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
        {searchResults.length > 0 && (
          <div className="absolute top-full mt-2 left-0 right-0 bg-popover border border-border rounded-md shadow-lg z-50 overflow-hidden">
            {searchResults.slice(0, 5).map(p => (
              <button key={p.id} onClick={() => { setSearchQuery(''); setSearchResults([]); navigate(`/product/${p.id}`); }}
                className="w-full flex items-center gap-3 p-3 border-b border-border bg-transparent text-left transition-colors hover:bg-muted last:border-0"
              >
                <img src={p.image} alt="" className="w-10 h-10 rounded-sm object-cover" />
                <div className="flex-1">
                  <p className="m-0 font-semibold text-foreground text-sm">{lang === 'en' ? p.nameEn : p.nameHi}</p>
                  <p className="m-0 text-xs text-muted-foreground">₹{p.price.toLocaleString('en-IN')} / {lang === 'en' ? p.unitEn : p.unitHi}</p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0 ml-auto" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Order Intent Toggle ──────────────────────────────── */}
      <div className="mb-8">
        <p className="text-xs font-bold tracking-widest uppercase text-muted-foreground mb-3">
          {lang === 'en' ? '👆 Choose how you want to order:' : '👆 ऑर्डर का तरीका चुनें:'}
        </p>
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
                className={`p-4 md:p-5 rounded-md text-left cursor-pointer transition-colors relative overflow-hidden border ${
                  active ? 'bg-primary border-primary text-primary-foreground' : 'bg-card border-border hover:border-foreground/50'
                }`}
              >
                {/* Selected indicator top strip */}
                {active && <div className="absolute top-0 left-0 right-0 h-1 bg-white/30" />}

                <div className="flex justify-between items-start mb-2">
                  <span className="text-2xl leading-none">{opt.icon}</span>
                  {active ? (
                    <span className="bg-white/20 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full tracking-wider">
                      ✓ {lang === 'en' ? 'SELECTED' : 'चुना'}
                    </span>
                  ) : (
                    <span className="w-5 h-5 rounded-full border-2 border-muted-foreground/30 inline-block" />
                  )}
                </div>
                <div className={`font-extrabold text-base mb-1 ${active ? 'text-white' : 'text-foreground'}`}>
                  {lang === 'en' ? opt.labelEn : opt.labelHi}
                </div>
                <div className={`text-xs ${active ? 'text-white/70' : 'text-muted-foreground'}`}>
                  {lang === 'en' ? opt.subEn : opt.subHi}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Quick Actions Row ────────────────────────────────── */}
      <div className="grid grid-cols-4 gap-2 md:gap-3 mb-10">
        {[
          { icon: '📋', labelEn: 'Custom Request', labelHi: 'ज़रूरत बताएं', path: '/add-requirement', bg: 'bg-amber-50 hover:bg-amber-100', color: 'text-amber-900' },
          { icon: '📦', labelEn: 'My Orders', labelHi: 'मेरे ऑर्डर', path: '/orders', bg: 'bg-green-50 hover:bg-green-100', color: 'text-green-800' },
          { icon: '📊', labelEn: 'Dashboard', labelHi: 'डैशबोर्ड', path: '/analytics', bg: 'bg-blue-50 hover:bg-blue-100', color: 'text-blue-800' },
          { icon: '❓', labelEn: 'Help', labelHi: 'सहायता', path: '/help', bg: 'bg-purple-50 hover:bg-purple-100', color: 'text-purple-800' },
        ].map(a => (
          <button key={a.path} onClick={() => navigate(a.path)}
            className={`${a.bg} border border-border rounded-md p-3 md:p-4 flex flex-col items-center gap-2 cursor-pointer transition-colors`}
          >
            <span className="text-2xl leading-none">{a.icon}</span>
            <span className={`text-[10px] md:text-xs font-bold text-center leading-tight ${a.color}`}>
              {lang === 'en' ? a.labelEn : a.labelHi}
            </span>
          </button>
        ))}
      </div>

      {/* ── Browse Categories ────────────────────────────────── */}
      <div className="mb-10">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-bold text-foreground">{t('categories')}</h2>
          <Button variant="link" onClick={() => navigate('/catalogue')} className="font-bold text-primary p-0 h-auto">
            {lang === 'en' ? 'View all' : 'सभी देखें'} <ArrowRight className="h-3 w-3 ml-1" />
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {categories.map((cat, i) => {
            const colors = CATEGORY_COLORS[i % CATEGORY_COLORS.length];
            const isExpanded = expandedCategory === cat.id;
            return (
              <div key={cat.id} 
                className={`rounded-md overflow-hidden border transition-colors cursor-pointer ${isExpanded ? `${colors.bg} ${colors.border}` : 'bg-card border-border hover:border-foreground'}`}
              >
                <button onClick={() => setExpandedCategory(isExpanded ? null : cat.id)}
                  className="w-full p-3.5 flex items-center gap-3 bg-transparent text-left"
                >
                  <span className="text-2xl leading-none">{cat.icon}</span>
                  <div className="flex-1">
                    <div className="font-bold text-sm text-foreground">
                      {lang === 'en' ? cat.nameEn : cat.nameHi}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {cat.subcategories.length} {lang === 'en' ? 'subcategories' : 'उपश्रेणी'}
                    </div>
                  </div>
                  <ChevronRight className={`h-4 w-4 text-muted-foreground shrink-0 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                </button>
                {isExpanded && (
                  <div className={`border-t ${colors.border} p-3 flex flex-wrap gap-2`}>
                    {cat.subcategories.map(sub => (
                      <button key={sub.id} onClick={() => navigate(`/catalogue?cat=${cat.id}&sub=${sub.id}`)}
                        className={`px-3 py-1.5 bg-card border ${colors.border} rounded-sm text-xs font-semibold text-foreground cursor-pointer transition-colors hover:bg-black/5`}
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

      {/* ── Featured Products ────────────────────────────────── */}
      <div>
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-bold text-foreground">{t('popularProducts')}</h2>
          <Button variant="link" onClick={() => navigate('/catalogue')} className="font-bold text-primary p-0 h-auto">
            {lang === 'en' ? 'View all' : 'सभी देखें'} <ArrowRight className="h-3 w-3 ml-1" />
          </Button>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {featuredProducts.map(product => (
            <ProductCard key={product.id} product={product} onClick={() => navigate(`/product/${product.id}`)} />
          ))}
        </div>
      </div>
    </div>
  );
}
