import { useLang } from '../../contexts/LangContext';
import { useCart } from '../../contexts/CartContext';
import { Plus, Minus } from 'lucide-react';

export default function ProductCard({ product, onClick }) {
  const { lang, t } = useLang();
  const { addToCart, nowCart, laterCart, orderType } = useCart();

  const name = lang === 'en' ? product.nameEn : product.nameHi;
  const unit = lang === 'en' ? product.unitEn : product.unitHi;

  const activeCart = orderType === 'now' ? nowCart : laterCart;
  const inCart = activeCart.find(i => i.id === product.id);

  const handleAdd = (e) => {
    e.stopPropagation();
    addToCart({
      id: product.id, type: 'catalog',
      nameEn: product.nameEn, nameHi: product.nameHi,
      price: product.price, unitEn: product.unitEn, unitHi: product.unitHi,
      image: product.image
    });
  };

  return (
    <div
      onClick={onClick}
      style={{
        backgroundColor: 'white',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border-color)',
        overflow: 'hidden',
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        transition: 'box-shadow 0.2s, transform 0.15s',
        boxShadow: 'var(--shadow-sm)',
      }}
      onMouseOver={e => { e.currentTarget.style.boxShadow = 'var(--shadow-md)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
      onMouseOut={e => { e.currentTarget.style.boxShadow = 'var(--shadow-sm)'; e.currentTarget.style.transform = 'none'; }}
    >
      {/* Image */}
      <div style={{ position: 'relative', height: '140px', backgroundColor: '#f9fafb', overflow: 'hidden' }}>
        <img
          src={product.image}
          alt={name}
          style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.3s' }}
          loading="lazy"
        />
        {/* Out of stock overlay */}
        {!product.inStock && (
          <div style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ backgroundColor: 'rgba(0,0,0,0.8)', color: 'white', padding: '4px 10px', borderRadius: 'var(--radius-full)', fontSize: '0.75rem', fontWeight: '700' }}>
              {lang === 'en' ? 'Out of Stock' : 'स्टॉक नहीं'}
            </span>
          </div>
        )}
        {/* Min order badge */}
        {product.minOrder > 1 && product.inStock && (
          <div style={{ position: 'absolute', top: '8px', left: '8px', backgroundColor: 'white', padding: '4px 10px', borderRadius: 'var(--radius-full)', fontSize: '0.7rem', fontWeight: '800', color: 'var(--text-main)', boxShadow: 'var(--shadow-sm)' }}>
            Min {product.minOrder}
          </div>
        )}
        {/* Brand badge */}
        {product.brand && product.brand !== 'Generic' && (
          <div style={{ position: 'absolute', top: '8px', right: '8px', backgroundColor: 'var(--accent-color)', padding: '4px 10px', borderRadius: 'var(--radius-full)', fontSize: '0.7rem', fontWeight: '800', color: 'white' }}>
            {product.brand}
          </div>
        )}
      </div>

      {/* Content */}
      <div style={{ padding: '10px 10px 12px', display: 'flex', flexDirection: 'column', flex: 1, gap: '4px' }}>
        <h3 style={{ fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)', lineHeight: 1.35, margin: 0 }}
          className="truncate-2">
          {name}
        </h3>

        <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', marginTop: '2px' }}>
          <span style={{ fontWeight: '800', fontSize: '1rem', color: 'var(--text-main)' }}>
            ₹{product.price.toLocaleString('en-IN')}
          </span>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '400' }}>/ {unit}</span>
        </div>

        {/* Add to Cart */}
        <div style={{ marginTop: 'auto', paddingTop: '8px' }} onClick={e => e.stopPropagation()}>
          {inCart ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'var(--accent-light)', border: '1.5px solid var(--accent-color)', borderRadius: 'var(--radius-full)', padding: '4px 6px' }}>
              <button style={{ padding: '4px 8px', color: 'var(--accent-color)', fontWeight: '800', fontSize: '1rem' }}>−</button>
              <span style={{ fontWeight: '700', fontSize: '0.9rem', color: 'var(--accent-color)' }}>{inCart.qty}</span>
              <button onClick={handleAdd} style={{ padding: '4px 8px', color: 'var(--accent-color)', fontWeight: '800', fontSize: '1rem' }}>+</button>
            </div>
          ) : (
            <button
              onClick={handleAdd}
              disabled={!product.inStock}
              style={{
                width: '100%', padding: '8px',
                backgroundColor: product.inStock ? 'var(--accent-color)' : 'var(--border-color)',
                color: product.inStock ? 'white' : 'var(--text-muted)',
                borderRadius: 'var(--radius-full)',
                fontWeight: '700', fontSize: '0.82rem',
                cursor: product.inStock ? 'pointer' : 'not-allowed',
                transition: 'background 0.15s',
              }}
              onMouseOver={e => { if (product.inStock) e.currentTarget.style.background = 'var(--accent-hover)'; }}
              onMouseOut={e => { if (product.inStock) e.currentTarget.style.background = 'var(--accent-color)'; }}
            >
              {product.inStock ? `+ ${t('add')}` : (lang === 'en' ? 'Unavailable' : 'अनुपलब्ध')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
