import { useLang } from '../../contexts/LangContext';
import { useCart } from '../../contexts/CartContext';
import Button from './Button';
import { Plus, Minus } from 'lucide-react';

export default function ProductCard({ product, onClick }) {
  const { lang, t } = useLang();
  const { addToCart, cart } = useCart();

  const name = lang === 'en' ? product.nameEn : product.nameHi;
  const unit = lang === 'en' ? product.unitEn : product.unitHi;
  const inCart = cart.find(i => i.id === product.id);

  const handleAdd = (e) => {
    e.stopPropagation();
    addToCart({
      id: product.id,
      type: 'catalog',
      nameEn: product.nameEn,
      nameHi: product.nameHi,
      price: product.price,
      unitEn: product.unitEn,
      unitHi: product.unitHi,
      image: product.image
    });
  };

  return (
    <div
      onClick={onClick}
      style={{
        backgroundColor: 'var(--surface-color)',
        borderRadius: 'var(--radius-md)',
        overflow: 'hidden',
        boxShadow: 'var(--shadow-sm)',
        border: '1px solid var(--border-color)',
        display: 'flex',
        flexDirection: 'column',
        cursor: 'pointer',
        transition: 'box-shadow 0.2s',
      }}
      onMouseOver={e => e.currentTarget.style.boxShadow = 'var(--shadow-md)'}
      onMouseOut={e => e.currentTarget.style.boxShadow = 'var(--shadow-sm)'}
    >
      <div style={{ height: '150px', overflow: 'hidden', backgroundColor: '#f9fafb', position: 'relative' }}>
        <img
          src={product.image}
          alt={name}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          loading="lazy"
        />
        {!product.inStock && (
          <div style={{
            position: 'absolute', inset: 0,
            backgroundColor: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <span style={{ color: 'white', fontWeight: '700', fontSize: '0.875rem', backgroundColor: 'rgba(0,0,0,0.6)', padding: '4px 10px', borderRadius: '4px' }}>
              {lang === 'en' ? 'Out of Stock' : 'स्टॉक में नहीं'}
            </span>
          </div>
        )}
        {product.minOrder > 1 && (
          <div style={{ position: 'absolute', top: '8px', left: '8px', backgroundColor: 'white', padding: '2px 8px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: '600', color: 'var(--text-muted)', boxShadow: 'var(--shadow-sm)' }}>
            Min: {product.minOrder} {unit}
          </div>
        )}
      </div>
      <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', flex: 1, gap: '6px' }}>
        <h3 style={{
          fontSize: '0.95rem',
          fontWeight: '600',
          color: 'var(--text-main)',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}>
          {name}
        </h3>
        <p style={{ color: 'var(--text-main)', fontWeight: '700', fontSize: '1rem', margin: 0 }}>
          ₹{product.price.toLocaleString('en-IN')}
          <span style={{ color: 'var(--text-muted)', fontWeight: '400', fontSize: '0.8rem' }}>
            {' '}/ {unit}
          </span>
        </p>

        <div style={{ marginTop: 'auto', paddingTop: '8px' }} onClick={e => e.stopPropagation()}>
          {inCart ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#f3f4f6', borderRadius: 'var(--radius-full)', padding: '4px 8px' }}>
              <button onClick={e => { e.stopPropagation(); }}>
                <Minus size={16} color="var(--text-main)" />
              </button>
              <span style={{ fontWeight: '700', fontSize: '0.95rem' }}>{inCart.qty} {lang === 'en' ? 'in cart' : 'कार्ट में'}</span>
              <button onClick={handleAdd}>
                <Plus size={16} color="var(--text-main)" />
              </button>
            </div>
          ) : (
            <button
              onClick={handleAdd}
              disabled={!product.inStock}
              style={{
                width: '100%',
                padding: '8px',
                border: '1px solid var(--primary-color)',
                borderRadius: 'var(--radius-sm)',
                fontWeight: '600',
                fontSize: '0.875rem',
                color: product.inStock ? 'var(--primary-color)' : 'var(--text-muted)',
                borderColor: product.inStock ? 'var(--primary-color)' : 'var(--border-color)',
                cursor: product.inStock ? 'pointer' : 'not-allowed',
                backgroundColor: 'transparent'
              }}
            >
              {product.inStock ? `+ ${t('add')}` : (lang === 'en' ? 'Unavailable' : 'अनुपलब्ध')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
