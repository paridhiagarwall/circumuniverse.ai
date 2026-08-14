import { useParams, useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import { products } from '../data/demo';
import Button from '../components/ui/Button';
import { Plus, CheckCircle2, MessageCircle, AlertCircle, ArrowRight } from 'lucide-react';
import { useState } from 'react';

export default function ProductDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lang, t } = useLang();
  const { addToCart, orderType, cart } = useCart();
  const [added, setAdded] = useState(false);

  const product = products.find(p => p.id === id);
  if (!product) return <div style={{ padding: '24px' }}>Product not found</div>;

  const name = lang === 'en' ? product.nameEn : product.nameHi;
  const desc = lang === 'en' ? product.descEn : product.descHi;
  const unit = lang === 'en' ? product.unitEn : product.unitHi;
  const inCart = cart.find(i => i.id === product.id);

  const handleAdd = () => {
    addToCart({
      id: product.id, type: 'catalog',
      nameEn: product.nameEn, nameHi: product.nameHi,
      price: product.price, unitEn: product.unitEn, unitHi: product.unitHi,
      image: product.image
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  };

  return (
    <div className="animate-fade-in" style={{ maxWidth: '700px', margin: '0 auto', paddingBottom: '64px' }}>

      {/* Image */}
      <div style={{ width: '100%', height: '350px', backgroundColor: '#f3f4f6', borderRadius: 'var(--radius-md)', overflow: 'hidden', marginBottom: '24px', position: 'relative', boxShadow: '0 8px 30px rgba(0,0,0,0.06)' }}>
        <img src={product.image} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        {!product.inStock && (
          <div style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ color: 'white', fontWeight: '700', fontSize: '1.25rem' }}>
              {lang === 'en' ? 'Out of Stock' : 'स्टॉक में नहीं'}
            </span>
          </div>
        )}
        <div style={{ position: 'absolute', top: '12px', right: '12px', backgroundColor: 'white', padding: '6px 14px', borderRadius: 'var(--radius-full)', fontSize: '0.75rem', fontWeight: '800', boxShadow: 'var(--shadow-md)' }}>
          {orderType === 'now' ? '⚡ Order Now' : '🕐 Order Later'}
        </div>
      </div>

      {/* Title & Price */}
      <h1 style={{ fontSize: '1.8rem', marginBottom: '6px', fontWeight: '900', letterSpacing: '-0.04em' }}>{name}</h1>
      <p style={{ fontSize: '1.6rem', fontWeight: '900', color: 'var(--text-main)', marginBottom: '12px' }}>
        ₹{product.price.toLocaleString('en-IN')}
        <span style={{ fontSize: '1.1rem', fontWeight: '600', color: 'var(--text-muted)' }}> / {unit}</span>
      </p>

      {product.minOrder > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', padding: '10px 14px', borderRadius: 'var(--radius-md)', marginBottom: '20px' }}>
          <AlertCircle size={18} color="#d97706" />
          <span style={{ fontSize: '0.9rem', color: '#92400e', fontWeight: '600' }}>
            {lang === 'en' ? `Minimum order: ${product.minOrder} ${unit}` : `न्यूनतम ऑर्डर: ${product.minOrder} ${unit}`}
          </span>
        </div>
      )}

      {/* In-cart indicator */}
      {inCart && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', padding: '12px 16px', borderRadius: 'var(--radius-md)', marginBottom: '16px' }}>
          <span style={{ color: '#15803d', fontWeight: '700', fontSize: '0.95rem' }}>
            ✓ {inCart.qty} {unit} {lang === 'en' ? 'in your cart' : 'आपके कार्ट में'}
          </span>
          <button onClick={() => navigate('/cart')} style={{ color: '#15803d', fontWeight: '800', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
            {lang === 'en' ? 'View Cart' : 'कार्ट देखें'} <ArrowRight size={16} />
          </button>
        </div>
      )}

      {/* Description */}
      <div style={{ backgroundColor: 'white', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '20px', marginBottom: '28px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
        <h3 style={{ marginBottom: '12px', fontWeight: '800' }}>{t('productDetails')}</h3>
        <p style={{ color: 'var(--text-muted)', lineHeight: '1.7', margin: 0, fontSize: '0.95rem' }}>{desc}</p>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <Button
          fullWidth size="lg"
          variant={added ? 'primary' : 'accent'}
          onClick={handleAdd}
          disabled={!product.inStock}
          icon={added ? CheckCircle2 : Plus}
          style={added ? { backgroundColor: '#16a34a' } : {}}
        >
          {added
            ? (lang === 'en' ? 'Added to Cart!' : 'कार्ट में जुड़ गया!')
            : (product.inStock ? t('addToRequirement') : (lang === 'en' ? 'Out of Stock' : 'उपलब्ध नहीं'))
          }
        </Button>
        <Button fullWidth size="lg" variant="outline" icon={MessageCircle}>
          {t('requestSample')}
        </Button>
      </div>
    </div>
  );
}
