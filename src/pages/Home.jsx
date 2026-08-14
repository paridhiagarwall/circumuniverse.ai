import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import { categories, products } from '../data/demo';
import { Search, ChevronRight, PlusCircle, Package, Zap, Clock, X, ArrowRight } from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';

const CATEGORY_COLORS = [
  { bg: '#fff7ed', border: '#fed7aa', icon: '🌾' },
  { bg: '#f0fdf4', border: '#bbf7d0', icon: '🔩' },
  { bg: '#eff6ff', border: '#bfdbfe', icon: '🚜' },
  { bg: '#fdf4ff', border: '#e9d5ff', icon: '🏗️' },
  { bg: '#fffbeb', border: '#fde68a', icon: '⚡' },
  { bg: '#f0fdfa', border: '#99f6e4', icon: '🔧' },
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
    <div className="animate-fade-in" style={{ paddingBottom: '64px' }}>

      {/* ── Hero Banner ─────────────────────────────────────── */}
      <div style={{
        background: 'var(--primary-color)',
        borderRadius: 'var(--radius-xl)',
        padding: '40px 28px',
        marginBottom: '24px',
        position: 'relative',
        overflow: 'hidden',
      }}>
        {/* Decorative circles */}
        <div style={{ position: 'absolute', top: '-40px', right: '-40px', width: '200px', height: '200px', borderRadius: '50%', background: 'rgba(249,115,22,0.12)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', bottom: '-60px', right: '60px', width: '150px', height: '150px', borderRadius: '50%', background: 'rgba(249,115,22,0.07)', pointerEvents: 'none' }} />

        <div style={{ position: 'relative', zIndex: 1, maxWidth: '560px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: 'rgba(249,115,22,0.2)', border: '1px solid rgba(249,115,22,0.4)', padding: '4px 12px', borderRadius: 'var(--radius-full)', marginBottom: '14px' }}>
            <span style={{ width: '6px', height: '6px', backgroundColor: 'var(--accent-color)', borderRadius: '50%', display: 'inline-block' }} />
            <span style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--accent-color)', letterSpacing: '0.06em' }}>
              {lang === 'en' ? '🇮🇳 INDIA\'S B2B SOURCING PLATFORM' : '🇮🇳 भारत का B2B सोर्सिंग प्लेटफ़ॉर्म'}
            </span>
          </div>
          <h1 style={{ color: 'white', fontSize: 'clamp(1.4rem, 4vw, 2rem)', marginBottom: '10px', lineHeight: 1.2 }}>
            {lang === 'en' ? 'Everything Your Business Needs, Sourced Directly' : 'आपके व्यवसाय की हर ज़रूरत, सीधे मंगाएं'}
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.65)', fontSize: '0.95rem', marginBottom: '24px', maxWidth: '440px', lineHeight: 1.7 }}>
            {lang === 'en'
              ? 'Order from our catalogue or tell us what you need — we source it at the best price.'
              : 'कैटलॉग से ऑर्डर करें या बताएं क्या चाहिए — हम सबसे अच्छे दाम पर दिलाते हैं।'}
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button onClick={() => navigate('/catalogue')} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '11px 22px', background: 'var(--accent-gradient)', color: 'white', borderRadius: 'var(--radius-md)', fontWeight: '700', fontSize: '0.95rem', transition: 'transform 0.15s, box-shadow 0.2s', boxShadow: '0 4px 14px rgba(139, 92, 246, 0.3)' }}
              onMouseOver={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 6px 20px rgba(236, 72, 153, 0.4)'; }}
              onMouseOut={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 4px 14px rgba(139, 92, 246, 0.3)'; }}>
              <Package size={17} /> {lang === 'en' ? 'Browse Catalogue' : 'कैटलॉग देखें'}
            </button>
            <button onClick={() => navigate('/add-requirement')} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '11px 22px', backgroundColor: 'rgba(255,255,255,0.12)', color: 'white', borderRadius: 'var(--radius-md)', fontWeight: '700', fontSize: '0.95rem', border: '1px solid rgba(255,255,255,0.25)', transition: 'background 0.2s' }}
              onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.2)'}
              onMouseOut={e => e.currentTarget.style.background = 'rgba(255,255,255,0.12)'}>
              <PlusCircle size={17} /> {lang === 'en' ? 'Custom Request' : 'अपनी ज़रूरत बताएं'}
            </button>
          </div>
        </div>
      </div>

      {/* ── Search Bar ──────────────────────────────────────── */}
      <div style={{ position: 'relative', marginBottom: '28px' }}>
        <div className="search-bar">
          <Search size={19} color="var(--accent-color)" />
          <input
            type="text"
            placeholder={t('search')}
            value={searchQuery}
            onChange={handleSearch}
            style={{ border: 'none', outline: 'none', width: '100%', fontSize: '0.95rem', background: 'transparent', color: 'var(--text-main)' }}
          />
          {searchQuery && (
            <button onClick={() => { setSearchQuery(''); setSearchResults([]); }}>
              <X size={16} color="var(--text-muted)" />
            </button>
          )}
        </div>
        {searchResults.length > 0 && (
          <div style={{ position: 'absolute', top: 'calc(100% + 8px)', left: 0, right: 0, backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-lg)', zIndex: 50, overflow: 'hidden' }}>
            {searchResults.slice(0, 5).map(p => (
              <button key={p.id} onClick={() => { setSearchQuery(''); setSearchResults([]); navigate(`/product/${p.id}`); }}
                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', borderBottom: '1px solid var(--border-subtle)', backgroundColor: 'transparent', textAlign: 'left', transition: 'background 0.15s' }}
                onMouseOver={e => e.currentTarget.style.backgroundColor = '#fafafa'}
                onMouseOut={e => e.currentTarget.style.backgroundColor = 'transparent'}>
                <img src={p.image} alt="" style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-sm)', objectFit: 'cover' }} />
                <div>
                  <p style={{ margin: 0, fontWeight: '600', color: 'var(--text-main)', fontSize: '0.9rem' }}>{lang === 'en' ? p.nameEn : p.nameHi}</p>
                  <p style={{ margin: 0, fontSize: '0.8rem' }}>₹{p.price.toLocaleString('en-IN')} / {lang === 'en' ? p.unitEn : p.unitHi}</p>
                </div>
                <ChevronRight size={14} color="var(--text-muted)" style={{ marginLeft: 'auto', flexShrink: 0 }} />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Order Intent Toggle ──────────────────────────────── */}
      <div style={{ marginBottom: '28px' }}>
        <p style={{ fontSize: '0.75rem', fontWeight: '700', letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '10px' }}>
          {lang === 'en' ? '👆 Choose how you want to order:' : '👆 ऑर्डर का तरीका चुनें:'}
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          {[
            {
              v: 'now', icon: '⚡',
              labelEn: 'Order Now', labelHi: 'अभी ऑर्डर',
              subEn: 'Immediate dispatch', subHi: 'तुरंत भेजें',
              activeColor: 'white', activeBg: 'var(--accent-gradient)', activeBorder: 'transparent',
              inactiveBorder: 'var(--border-color)', inactiveBg: 'white',
            },
            {
              v: 'later', icon: '🕐',
              labelEn: 'Order for Later', labelHi: 'बाद के लिए',
              subEn: 'Schedule delivery', subHi: 'डिलीवरी शेड्यूल',
              activeColor: 'white', activeBg: '#09090b', activeBorder: 'transparent',
              inactiveBorder: 'var(--border-color)', inactiveBg: 'white',
            },
          ].map(opt => {
            const active = orderType === opt.v;
            return (
              <button key={opt.v} onClick={() => { setOrderType(opt.v); navigate('/catalogue'); }}
                style={{
                  padding: '18px 16px', borderRadius: 'var(--radius-md)', textAlign: 'left', cursor: 'pointer',
                  border: `2px solid ${active ? opt.activeBorder : opt.inactiveBorder}`,
                  background: active ? opt.activeBg : opt.inactiveBg,
                  boxShadow: active ? '0 8px 24px rgba(139, 92, 246, 0.25)' : 'none',
                  transition: 'all 0.2s',
                  position: 'relative', overflow: 'hidden',
                }}>
                {/* Selected indicator top strip */}
                {active && <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '4px', backgroundColor: 'rgba(255,255,255,0.35)' }} />}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                  <span style={{ fontSize: '1.8rem', lineHeight: 1 }}>{opt.icon}</span>
                  {active ? (
                    <span style={{ backgroundColor: 'rgba(255,255,255,0.25)', color: 'white', fontSize: '0.65rem', fontWeight: '800', padding: '2px 8px', borderRadius: '999px', letterSpacing: '0.05em' }}>
                      ✓ {lang === 'en' ? 'SELECTED' : 'चुना'}
                    </span>
                  ) : (
                    <span style={{ width: '20px', height: '20px', borderRadius: '50%', border: '2px solid #d1d5db', display: 'inline-block' }} />
                  )}
                </div>
                <div style={{ fontWeight: '800', fontSize: '1rem', color: active ? 'white' : 'var(--text-main)', marginBottom: '4px' }}>
                  {lang === 'en' ? opt.labelEn : opt.labelHi}
                </div>
                <div style={{ fontSize: '0.78rem', color: active ? 'rgba(255,255,255,0.75)' : 'var(--text-muted)', lineHeight: 1.4 }}>
                  {lang === 'en' ? opt.subEn : opt.subHi}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Quick Actions Row ────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px', marginBottom: '32px' }}>
        {[
          { icon: '📋', labelEn: 'Custom Request', labelHi: 'ज़रूरत बताएं', path: '/add-requirement', bg: '#fffbeb', color: '#92400e' },
          { icon: '📦', labelEn: 'My Orders', labelHi: 'मेरे ऑर्डर', path: '/orders', bg: '#f0fdf4', color: '#15803d' },
          { icon: '📊', labelEn: 'Dashboard', labelHi: 'डैशबोर्ड', path: '/analytics', bg: '#eff6ff', color: '#1d4ed8' },
          { icon: '❓', labelEn: 'Help', labelHi: 'सहायता', path: '/help', bg: '#fdf4ff', color: '#7c3aed' },
        ].map(a => (
          <button key={a.path} onClick={() => navigate(a.path)}
            style={{ backgroundColor: a.bg, borderRadius: 'var(--radius-md)', padding: '16px 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', border: 'none', cursor: 'pointer', transition: 'transform 0.15s, box-shadow 0.15s' }}
            onMouseOver={e => { e.currentTarget.style.transform = 'translateY(-3px) scale(1.02)'; e.currentTarget.style.boxShadow = '0 6px 16px rgba(0,0,0,0.06)'; }}
            onMouseOut={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = 'none'; }}>
            <span style={{ fontSize: '1.5rem', lineHeight: 1 }}>{a.icon}</span>
            <span style={{ fontSize: '0.72rem', fontWeight: '700', color: a.color, textAlign: 'center', lineHeight: 1.3 }}>
              {lang === 'en' ? a.labelEn : a.labelHi}
            </span>
          </button>
        ))}
      </div>

      {/* ── Browse Categories ────────────────────────────────── */}
      <div style={{ marginBottom: '36px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '1.2rem' }}>{t('categories')}</h2>
          <button onClick={() => navigate('/catalogue')} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.82rem', fontWeight: '700', color: 'var(--accent-color)' }}>
            {lang === 'en' ? 'View all' : 'सभी देखें'} <ArrowRight size={14} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
          {categories.map((cat, i) => {
            const colors = CATEGORY_COLORS[i % CATEGORY_COLORS.length];
            const isExpanded = expandedCategory === cat.id;
            return (
              <div key={cat.id} style={{ borderRadius: 'var(--radius-md)', overflow: 'hidden', border: `1.5px solid ${isExpanded ? colors.border : 'var(--border-color)'}`, backgroundColor: isExpanded ? colors.bg : 'white', transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)', cursor: 'pointer' }}
                onMouseOver={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 10px 40px rgba(139, 92, 246, 0.08)'; }}
                onMouseOut={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = 'none'; }}>
                <button onClick={() => setExpandedCategory(isExpanded ? null : cat.id)}
                  style={{ width: '100%', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: 'transparent' }}>
                  <span style={{ fontSize: '1.5rem', lineHeight: 1 }}>{cat.icon}</span>
                  <div style={{ flex: 1, textAlign: 'left' }}>
                    <div style={{ fontWeight: '700', fontSize: '0.9rem', color: 'var(--text-main)' }}>
                      {lang === 'en' ? cat.nameEn : cat.nameHi}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {cat.subcategories.length} {lang === 'en' ? 'subcategories' : 'उपश्रेणी'}
                    </div>
                  </div>
                  <ChevronRight size={16} color="var(--text-muted)" style={{ transform: isExpanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} />
                </button>
                {isExpanded && (
                  <div style={{ borderTop: `1px solid ${colors.border}`, padding: '10px 12px', display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
                    {cat.subcategories.map(sub => (
                      <button key={sub.id} onClick={() => navigate(`/catalogue?cat=${cat.id}&sub=${sub.id}`)}
                        style={{ padding: '5px 12px', backgroundColor: 'white', border: `1px solid ${colors.border}`, borderRadius: 'var(--radius-full)', fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-main)', cursor: 'pointer', transition: 'background 0.15s' }}
                        onMouseOver={e => e.currentTarget.style.backgroundColor = colors.bg}
                        onMouseOut={e => e.currentTarget.style.backgroundColor = 'white'}>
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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '1.2rem' }}>{t('popularProducts')}</h2>
          <button onClick={() => navigate('/catalogue')} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.82rem', fontWeight: '700', color: 'var(--accent-color)' }}>
            {lang === 'en' ? 'View all' : 'सभी देखें'} <ArrowRight size={14} />
          </button>
        </div>
        <div className="grid-cols-responsive">
          {featuredProducts.map(product => (
            <ProductCard key={product.id} product={product} onClick={() => navigate(`/product/${product.id}`)} />
          ))}
        </div>
      </div>
    </div>
  );
}
