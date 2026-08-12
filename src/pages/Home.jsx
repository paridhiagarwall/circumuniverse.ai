import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import { categories, products } from '../data/demo';
import { Search, ChevronRight, PlusCircle, Package, Zap, Clock, Star } from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';

export default function Home() {
  const { lang, t } = useLang();
  const navigate = useNavigate();
  const { cartCount } = useCart();

  const [expandedCategory, setExpandedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);

  const toggleCategory = (id) => {
    setExpandedCategory(prev => prev === id ? null : id);
  };

  const handleSearch = (e) => {
    const q = e.target.value;
    setSearchQuery(q);
    if (q.trim().length > 1) {
      const results = products.filter(p =>
        p.nameEn.toLowerCase().includes(q.toLowerCase()) ||
        p.nameHi.includes(q)
      );
      setSearchResults(results);
    } else {
      setSearchResults([]);
    }
  };

  const featuredProducts = products.filter(p => p.inStock).slice(0, 4);

  return (
    <div className="animate-fade-in" style={{ paddingBottom: '64px' }}>

      {/* Hero */}
      <div style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
        color: 'white',
        padding: '48px 24px 40px',
        borderRadius: 'var(--radius-lg)',
        marginBottom: '32px',
        position: 'relative',
        overflow: 'hidden'
      }}>
        <div style={{ position: 'relative', zIndex: 1, maxWidth: '600px' }}>
          <div style={{ 
            display: 'inline-block',
            backgroundColor: 'rgba(255,255,255,0.1)', 
            padding: '4px 12px', 
            borderRadius: 'var(--radius-full)', 
            fontSize: '0.75rem', 
            fontWeight: '600',
            marginBottom: '16px',
            letterSpacing: '0.05em'
          }}>
            {lang === 'en' ? '🇮🇳 INDIA\'S B2B SOURCING PLATFORM' : '🇮🇳 भारत का B2B सोर्सिंग प्लेटफ़ॉर्म'}
          </div>
          <h1 style={{ fontSize: '2rem', marginBottom: '12px', lineHeight: '1.2' }}>
            {lang === 'en' ? 'Everything Your Business Needs, Sourced Directly' : 'आपके व्यवसाय की हर ज़रूरत, सीधे मंगाएं'}
          </h1>
          <p style={{ opacity: 0.75, fontSize: '1rem', marginBottom: '24px', maxWidth: '480px' }}>
            {lang === 'en' 
              ? 'Order from catalogue or tell us what you need — we source it for you at the best price.' 
              : 'कैटलॉग से ऑर्डर करें या बताएं क्या चाहिए — हम आपको सबसे अच्छे दाम पर दिलाते हैं।'}
          </p>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <button
              onClick={() => navigate('/catalogue')}
              style={{
                backgroundColor: 'white',
                color: '#0f172a',
                padding: '12px 24px',
                borderRadius: 'var(--radius-full)',
                fontWeight: '700',
                display: 'flex', alignItems: 'center', gap: '8px',
                cursor: 'pointer', border: 'none'
              }}
            >
              <Package size={18} />
              {lang === 'en' ? 'Browse Catalogue' : 'कैटलॉग देखें'}
            </button>
            <button
              onClick={() => navigate('/add-requirement')}
              style={{
                backgroundColor: 'rgba(255,255,255,0.15)',
                color: 'white',
                padding: '12px 24px',
                borderRadius: 'var(--radius-full)',
                fontWeight: '700',
                display: 'flex', alignItems: 'center', gap: '8px',
                cursor: 'pointer', border: '1px solid rgba(255,255,255,0.3)'
              }}
            >
              <PlusCircle size={18} />
              {lang === 'en' ? 'Custom Requirement' : 'अपनी ज़रूरत बताएं'}
            </button>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div style={{ position: 'relative', marginBottom: '32px' }}>
        <div style={{ 
          backgroundColor: 'white', 
          padding: '14px 16px', 
          borderRadius: 'var(--radius-full)',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          boxShadow: 'var(--shadow-md)',
          border: '1px solid var(--border-color)',
        }}>
          <Search size={20} color="var(--text-muted)" />
          <input
            type="text"
            placeholder={t('search')}
            value={searchQuery}
            onChange={handleSearch}
            style={{ border: 'none', outline: 'none', width: '100%', fontSize: '1rem', background: 'transparent' }}
          />
        </div>
        {searchResults.length > 0 && (
          <div style={{
            position: 'absolute', top: '56px', left: 0, right: 0,
            backgroundColor: 'white', border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-lg)',
            zIndex: 20, overflow: 'hidden'
          }}>
            {searchResults.map(p => (
              <div
                key={p.id}
                onClick={() => { setSearchQuery(''); setSearchResults([]); navigate(`/product/${p.id}`); }}
                style={{ padding: '14px 16px', cursor: 'pointer', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '12px' }}
                onMouseOver={e => e.currentTarget.style.backgroundColor = '#f9fafb'}
                onMouseOut={e => e.currentTarget.style.backgroundColor = 'white'}
              >
                <img src={p.image} alt="" style={{ width: '40px', height: '40px', objectFit: 'cover', borderRadius: 'var(--radius-sm)' }} />
                <div>
                  <p style={{ fontWeight: '500', color: 'var(--text-main)', margin: 0 }}>{lang === 'en' ? p.nameEn : p.nameHi}</p>
                  <p style={{ fontSize: '0.875rem', margin: 0 }}>₹{p.price} / {lang === 'en' ? p.unitEn : p.unitHi}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Action Tiles */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '40px' }}>
        <div
          onClick={() => { navigate('/catalogue'); }}
          style={{ backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', padding: '20px 16px', borderRadius: 'var(--radius-md)', cursor: 'pointer' }}
        >
          <Zap size={28} color="#0284c7" style={{ marginBottom: '8px' }} />
          <h3 style={{ fontSize: '1rem', color: '#0f172a', marginBottom: '4px' }}>{lang === 'en' ? 'Order Now' : 'अभी ऑर्डर करें'}</h3>
          <p style={{ fontSize: '0.875rem' }}>{lang === 'en' ? 'Immediate dispatch' : 'तुरंत भेजें'}</p>
        </div>
        <div
          onClick={() => { navigate('/catalogue'); }}
          style={{ backgroundColor: '#fafafa', border: '1px solid #e5e7eb', padding: '20px 16px', borderRadius: 'var(--radius-md)', cursor: 'pointer' }}
        >
          <Clock size={28} color="#6b7280" style={{ marginBottom: '8px' }} />
          <h3 style={{ fontSize: '1rem', color: '#0f172a', marginBottom: '4px' }}>{lang === 'en' ? 'Order for Later' : 'बाद के लिए ऑर्डर'}</h3>
          <p style={{ fontSize: '0.875rem' }}>{lang === 'en' ? 'Schedule delivery' : 'डिलीवरी शेड्यूल करें'}</p>
        </div>
        <div
          onClick={() => navigate('/add-requirement')}
          style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', padding: '20px 16px', borderRadius: 'var(--radius-md)', cursor: 'pointer' }}
        >
          <PlusCircle size={28} color="#d97706" style={{ marginBottom: '8px' }} />
          <h3 style={{ fontSize: '1rem', color: '#0f172a', marginBottom: '4px' }}>{t('customRequirement')}</h3>
          <p style={{ fontSize: '0.875rem' }}>{lang === 'en' ? 'Not in catalogue?' : 'कैटलॉग में नहीं?'}</p>
        </div>
        <div
          onClick={() => navigate('/orders')}
          style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', padding: '20px 16px', borderRadius: 'var(--radius-md)', cursor: 'pointer' }}
        >
          <Star size={28} color="#16a34a" style={{ marginBottom: '8px' }} />
          <h3 style={{ fontSize: '1rem', color: '#0f172a', marginBottom: '4px' }}>{lang === 'en' ? 'My Orders' : 'मेरे ऑर्डर'}</h3>
          <p style={{ fontSize: '0.875rem' }}>{lang === 'en' ? 'Track & manage' : 'ट्रैक करें'}</p>
        </div>
      </div>

      {/* Categories */}
      <div style={{ marginBottom: '40px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2>{t('categories')}</h2>
          <button onClick={() => navigate('/catalogue')} style={{ color: 'var(--text-muted)', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
            {lang === 'en' ? 'View all' : 'सभी देखें'} <ChevronRight size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {categories.map(cat => (
            <div
              key={cat.id}
              style={{
                backgroundColor: 'var(--surface-color)',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
                overflow: 'hidden'
              }}
            >
              <div
                onClick={() => toggleCategory(cat.id)}
                style={{
                  padding: '16px 20px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                  backgroundColor: expandedCategory === cat.id ? '#f9fafb' : 'white',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span style={{ fontSize: '1.5rem' }}>{cat.icon}</span>
                  <span style={{ fontSize: '1.1rem', fontWeight: '600' }}>
                    {lang === 'en' ? cat.nameEn : cat.nameHi}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    {cat.subcategories.length} {lang === 'en' ? 'sub' : 'उप'}
                  </span>
                  <ChevronRight
                    size={20}
                    color="var(--text-muted)"
                    style={{
                      transform: expandedCategory === cat.id ? 'rotate(90deg)' : 'rotate(0deg)',
                      transition: 'transform 0.25s ease'
                    }}
                  />
                </div>
              </div>

              {expandedCategory === cat.id && (
                <div style={{ borderTop: '1px solid var(--border-color)', backgroundColor: '#f9fafb', padding: '12px 16px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '8px' }}>
                    {cat.subcategories.map(sub => (
                      <button
                        key={sub.id}
                        onClick={() => navigate(`/catalogue?cat=${cat.id}&sub=${sub.id}`)}
                        style={{
                          backgroundColor: 'white',
                          border: '1px solid var(--border-color)',
                          padding: '10px 14px',
                          borderRadius: 'var(--radius-sm)',
                          cursor: 'pointer',
                          fontWeight: '500',
                          textAlign: 'left',
                          fontSize: '0.9rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}
                      >
                        <ChevronRight size={14} color="var(--text-muted)" />
                        {lang === 'en' ? sub.nameEn : sub.nameHi}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Popular Products */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2>{t('popularProducts')}</h2>
          <button onClick={() => navigate('/catalogue')} style={{ color: 'var(--text-muted)', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
            {lang === 'en' ? 'View all' : 'सभी देखें'} <ChevronRight size={16} />
          </button>
        </div>
        <div className="grid-cols-responsive">
          {featuredProducts.map(product => (
            <ProductCard
              key={product.id}
              product={product}
              onClick={() => navigate(`/product/${product.id}`)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
