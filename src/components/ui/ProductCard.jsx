import { useNavigate, useLocation } from 'react-router-dom';
import { useCart } from '../../contexts/CartContext';
import { useAuth } from '../../contexts/AuthContext';
import { Plus, Minus } from 'lucide-react';
import { Button } from './Button';
import { useLang } from '../../lib/i18n';

export default function ProductCard({ product, onClick, compareMode = false, compareSelected = false, onToggleCompare }) {
  const { t, tf } = useLang();
  const { addToCart, updateQty, cart } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const name = tf(product, 'name');
  const unit = tf(product, 'unit');

  // A cart item's shape differs by source: the persisted (logged-in) cart from
  // GET /cart has `.id` as the CartItem row's own id and the product
  // reference on `.productId`; the offline/local-only cart (CartContext's
  // !user branch) stores the product's own id directly on `.id`. Matching
  // only `i.id === product.id` — as this used to — never matches the
  // logged-in shape, so the qty stepper below never showed for a real
  // (server-backed) cart, only ever the plain "Add to Cart" button.
  const inCart = cart.find(i => i.productId === product.id || i.id === product.id);

  const handleAdd = async (e) => {
    e.stopPropagation();
    // Guests can browse but a cart needs an account (issue #106).
    if (!user) {
      navigate('/auth', { state: { from: location } });
      return;
    }
    try {
      await addToCart({
        id: product.id, type: 'catalog',
        nameEn: product.nameEn, nameHi: product.nameHi,
        price: product.price, unitEn: product.unitEn, unitHi: product.unitHi,
        image: product.image
      });
    } catch (err) {
      alert('Failed to add to cart. Please try again.');
    }
  };

  const handleMinus = async (e) => {
    e.stopPropagation();
    if (inCart) {
      try {
        await updateQty(inCart.id, inCart.type, inCart.qty - 1);
      } catch (err) {
        alert('Failed to update quantity.');
      }
    }
  };

  return (
    <div
      onClick={compareMode ? undefined : onClick}
      data-testid="product-card"
      className={`bg-white rounded-xl border overflow-hidden flex flex-col transition-all ${
        compareMode
          ? `cursor-default ${compareSelected ? 'border-primary ring-2 ring-primary' : 'border-slate-200'}`
          : 'cursor-pointer border-slate-200 hover:shadow-md hover:border-primary'
      }`}
    >
      {/* Image */}
      <div className="relative h-[140px] md:h-[160px] bg-slate-50 overflow-hidden border-b border-slate-100">
        {compareMode && (
          <label className="absolute top-2 left-2 z-10 flex items-center justify-center w-6 h-6 rounded-md bg-white/95 border border-slate-300 shadow-xs cursor-pointer">
            <input
              type="checkbox"
              checked={compareSelected}
              onChange={(e) => { e.stopPropagation(); onToggleCompare?.(product.id); }}
              onClick={(e) => e.stopPropagation()}
              className="w-4 h-4 accent-primary cursor-pointer"
              aria-label={`Compare ${tf(product, 'name')}`}
            />
          </label>
        )}
        <img
          src={product.image}
          alt={name}
          className="w-full h-full object-cover mix-blend-multiply"
          loading="lazy"
        />
        {/* Out of stock / not currently offered overlay */}
        {!product.inStock && (
          <div className="absolute inset-0 bg-white/80 flex items-center justify-center backdrop-blur-[1px]">
            <span className="bg-slate-800 text-white px-3 py-1 rounded text-xs font-bold shadow-xs">
              {product.type === 'service' ? t('Not Currently Offered') : t('Out of Stock')}
            </span>
          </div>
        )}
        {/* Top-left badge: Service label, or the min-order badge for a physical product */}
        {product.type === 'service' ? (
          <div className="absolute top-2 left-2 bg-white/90 backdrop-blur-xs px-2 py-0.5 rounded text-[10px] font-bold text-slate-700 border border-slate-200 shadow-xs">
            {t('Service')}
          </div>
        ) : product.minOrder > 1 && product.inStock && (
          <div className="absolute top-2 left-2 bg-white/90 backdrop-blur-xs px-2 py-0.5 rounded text-[10px] font-bold text-slate-700 border border-slate-200 shadow-xs">
            {t('Min')} {product.minOrder}
          </div>
        )}
        {/* Brand badge */}
        {product.brand && product.brand !== 'Generic' && (
          <div className="absolute top-2 right-2 bg-slate-800/90 backdrop-blur-xs px-2 py-0.5 rounded text-[10px] font-bold text-white shadow-xs">
            {product.brand}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-3 flex flex-col flex-1 gap-1">
        <h3 className="text-sm font-bold text-slate-900 leading-snug m-0 line-clamp-2">
          {name}
        </h3>

        <div className="flex items-baseline gap-1.5 mt-1 mb-2 flex-wrap">
          <span className="font-extrabold text-base text-slate-900">
            ₹{product.price.toLocaleString('en-IN')}
          </span>
          {product.mrp > product.price && (
            <span className="text-xs text-slate-400 line-through">₹{product.mrp.toLocaleString('en-IN')}</span>
          )}
          <span className="text-[11px] font-medium text-slate-500">/ {unit}</span>
        </div>

        {/* Add to Cart */}
        <div className="mt-auto pt-1" onClick={e => e.stopPropagation()}>
          {inCart ? (
            <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg p-1">
              <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-600 hover:text-slate-900" onClick={handleMinus}>
                <Minus className="h-4 w-4" />
              </Button>
              <span className="font-bold text-sm text-slate-900">{inCart.qty}</span>
              <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-600 hover:text-slate-900" onClick={handleAdd}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Button
              onClick={handleAdd}
              disabled={!product.inStock}
              variant="default"
              className={`w-full h-10 text-xs font-bold rounded-lg shadow-xs ${product.inStock ? 'bg-cta hover:bg-cta-hover text-cta-foreground' : 'bg-slate-100 text-slate-400'}`}
            >
              {product.inStock ? `+ ${t('Add to Cart')}` : (t('Unavailable'))}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
