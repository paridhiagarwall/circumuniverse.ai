import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import Button from '../components/ui/Button';
import { Minus, Plus, Trash2, ArrowRight, ShoppingCart, PlusCircle, Zap, Clock } from 'lucide-react';

function CartTabContent({ items, cartType, lang, t, updateQty, removeFromCart, navigate, getEstimatedTotal }) {
  const total = getEstimatedTotal(cartType);

  if (items.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '48px 16px' }}>
        <ShoppingCart size={48} color="var(--border-color)" style={{ marginBottom: '16px' }} />
        <h3 style={{ marginBottom: '8px' }}>
          {cartType === 'now'
            ? (lang === 'en' ? 'No immediate orders yet' : 'कोई तत्काल ऑर्डर नहीं')
            : (lang === 'en' ? 'No scheduled orders yet' : 'कोई शेड्यूल ऑर्डर नहीं')}
        </h3>
        <p style={{ marginBottom: '24px', fontSize: '0.875rem' }}>
          {lang === 'en' ? 'Browse the catalogue and add products.' : 'कैटलॉग देखें और उत्पाद जोड़ें।'}
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '300px', margin: '0 auto' }}>
          <Button onClick={() => navigate('/catalogue')}>{t('startBrowsing')}</Button>
          <Button variant="outline" icon={PlusCircle} onClick={() => navigate('/add-requirement')}>
            {t('customRequirement')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
        {items.map((item, idx) => {
          const name = item.type === 'custom' ? item.name : (lang === 'en' ? item.nameEn : item.nameHi);
          const itemTotal = (item.price || 0) * item.qty;
          return (
            <div key={`${item.id}-${idx}`} style={{
              backgroundColor: 'white', border: '1px solid var(--border-color)',
              padding: '14px', borderRadius: 'var(--radius-md)', display: 'flex', gap: '12px', alignItems: 'flex-start'
            }}>
              {item.image
                ? <img src={item.image} alt={name} style={{ width: '64px', height: '64px', borderRadius: 'var(--radius-sm)', objectFit: 'cover', flexShrink: 0 }} />
                : <div style={{ width: '64px', height: '64px', backgroundColor: '#f3f4f6', borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: '1.5rem' }}>📦</div>
              }
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <h3 style={{ fontSize: '0.9rem', fontWeight: '600', margin: '0 0 2px', flex: 1 }}>{name}</h3>
                  <button onClick={() => removeFromCart(item.id, item.type, cartType)} style={{ color: '#d1d5db', flexShrink: 0 }}>
                    <Trash2 size={15} />
                  </button>
                </div>
                {item.type === 'custom'
                  ? <span style={{ fontSize: '0.7rem', backgroundColor: '#fef3c7', color: '#92400e', padding: '1px 7px', borderRadius: '4px', display: 'inline-block', marginBottom: '6px' }}>
                    {t('customRequirement')}
                  </span>
                  : <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '0 0 8px' }}>
                    ₹{item.price?.toLocaleString('en-IN')} / {lang === 'en' ? item.unitEn : item.unitHi}
                  </p>
                }
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', border: '1px solid var(--border-color)', borderRadius: '999px', overflow: 'hidden' }}>
                    <button onClick={() => updateQty(item.id, item.type, item.qty - 1, cartType)} style={{ padding: '5px 10px', backgroundColor: '#f9fafb' }}><Minus size={13} /></button>
                    <span style={{ padding: '5px 12px', fontWeight: '700', fontSize: '0.9rem' }}>{item.qty}</span>
                    <button onClick={() => updateQty(item.id, item.type, item.qty + 1, cartType)} style={{ padding: '5px 10px', backgroundColor: '#f9fafb' }}><Plus size={13} /></button>
                  </div>
                  {itemTotal > 0 && <span style={{ fontWeight: '700', fontSize: '0.95rem' }}>₹{itemTotal.toLocaleString('en-IN')}</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add more */}
      <button onClick={() => navigate('/catalogue')} style={{ width: '100%', padding: '11px', border: '1px dashed var(--border-color)', borderRadius: 'var(--radius-md)', color: 'var(--text-muted)', fontWeight: '500', marginBottom: '20px', backgroundColor: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '0.9rem' }}>
        <PlusCircle size={16} /> {lang === 'en' ? 'Add more products' : 'और उत्पाद जोड़ें'}
      </button>

      {/* Summary */}
      <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '18px' }}>
        <h3 style={{ marginBottom: '12px', fontSize: '1rem' }}>{lang === 'en' ? 'Order Summary' : 'ऑर्डर सारांश'}</h3>
        {items.map((item, idx) => {
          const name = item.type === 'custom' ? item.name : (lang === 'en' ? item.nameEn : item.nameHi);
          return (
            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '6px' }}>
              <span style={{ flex: 1, color: 'var(--text-muted)' }}>{name} × {item.qty}</span>
              <span style={{ fontWeight: '500' }}>{item.price ? `₹${(item.price * item.qty).toLocaleString('en-IN')}` : '--'}</span>
            </div>
          );
        })}
        <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '12px', marginTop: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: '700' }}>{t('estimatedTotal')}</span>
          <span style={{ fontWeight: '800', fontSize: '1.25rem' }}>₹{total.toLocaleString('en-IN')}</span>
        </div>
        <p style={{ fontSize: '0.72rem', marginTop: '4px' }}>
          {lang === 'en' ? '* Final price confirmed after sourcing' : '* सोर्सिंग के बाद अंतिम कीमत तय होगी'}
        </p>
        <Button fullWidth size="lg" icon={ArrowRight} style={{ marginTop: '14px' }} onClick={() => navigate('/checkout')}>
          {t('checkout')}
        </Button>
      </div>
    </>
  );
}

export default function RequirementCart() {
  const { lang, t } = useLang();
  const { nowCart, laterCart, updateQty, removeFromCart, getEstimatedTotal, nowCartCount, laterCartCount } = useCart();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('now');

  const totalItems = nowCartCount + laterCartCount;

  if (totalItems === 0) {
    return (
      <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', textAlign: 'center', padding: '24px' }}>
        <ShoppingCart size={64} color="var(--border-color)" style={{ marginBottom: '24px' }} />
        <h2 style={{ marginBottom: '8px' }}>{t('emptyCart')}</h2>
        <p style={{ marginBottom: '32px', maxWidth: '300px' }}>
          {lang === 'en' ? 'Add products from our catalogue or submit a custom requirement.' : 'कैटलॉग से उत्पाद जोड़ें या अपनी ज़रूरत बताएं।'}
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%', maxWidth: '320px' }}>
          <Button fullWidth onClick={() => navigate('/catalogue')}>{t('startBrowsing')}</Button>
          <Button fullWidth variant="outline" icon={PlusCircle} onClick={() => navigate('/add-requirement')}>{t('customRequirement')}</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in" style={{ paddingBottom: '48px', maxWidth: '800px', margin: '0 auto' }}>
      <h1 style={{ marginBottom: '20px' }}>{t('cart')}</h1>

      {/* Tab Switcher */}
      <div style={{ display: 'flex', backgroundColor: '#f3f4f6', padding: '4px', borderRadius: 'var(--radius-md)', marginBottom: '16px' }}>
        {[
          { key: 'now', icon: <Zap size={15} />, labelEn: `Order Now (${nowCartCount})`, labelHi: `अभी ऑर्डर (${nowCartCount})` },
          { key: 'later', icon: <Clock size={15} />, labelEn: `Order Later (${laterCartCount})`, labelHi: `बाद में (${laterCartCount})` }
        ].map(tab => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)} style={{
            flex: 1, padding: '10px', borderRadius: 'var(--radius-sm)',
            backgroundColor: activeTab === tab.key ? (tab.key === 'now' ? '#0f172a' : '#4b5563') : 'transparent',
            color: activeTab === tab.key ? 'white' : 'var(--text-muted)',
            fontWeight: '600', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
            transition: 'all 0.2s', fontSize: '0.9rem'
          }}>
            {tab.icon} {lang === 'en' ? tab.labelEn : tab.labelHi}
          </button>
        ))}
      </div>

      {/* Tab Info */}
      <div style={{ backgroundColor: activeTab === 'now' ? '#f0f9ff' : '#f9fafb', border: `1px solid ${activeTab === 'now' ? '#bae6fd' : 'var(--border-color)'}`, borderRadius: 'var(--radius-sm)', padding: '9px 14px', marginBottom: '16px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
        {activeTab === 'now'
          ? (lang === 'en' ? '⚡ Items here will be dispatched immediately after order confirmation.' : '⚡ ऑर्डर पुष्टि के बाद इन आइटमों को तुरंत भेजा जाएगा।')
          : (lang === 'en' ? '🕐 Items here are saved for a future scheduled delivery date.' : '🕐 ये आइटम भविष्य की डिलीवरी तारीख के लिए सहेजे गए हैं।')}
      </div>

      <CartTabContent
        items={activeTab === 'now' ? nowCart : laterCart}
        cartType={activeTab}
        lang={lang} t={t}
        updateQty={updateQty}
        removeFromCart={removeFromCart}
        navigate={navigate}
        getEstimatedTotal={getEstimatedTotal}
      />
    </div>
  );
}
