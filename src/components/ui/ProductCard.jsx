import { useLang } from '../../contexts/LangContext';
import { useCart } from '../../contexts/CartContext';
import { Plus, Minus } from 'lucide-react';
import { Button } from './Button';

export default function ProductCard({ product, onClick }) {
  const { lang } = useLang();
  const { addToCart, updateQty, nowCart, laterCart, orderType } = useCart();

  const name = lang === 'en' ? product.nameEn : product.nameHi;
  const unit = lang === 'en' ? product.unitEn : product.unitHi;

  const activeCart = orderType === 'now' ? nowCart : laterCart;
  // A cart item's shape differs by source: the persisted (logged-in) cart from
  // GET /cart has `.id` as the CartItem row's own id and the product
  // reference on `.productId`; the offline/local-only cart (CartContext's
  // !user branch) stores the product's own id directly on `.id`. Matching
  // only `i.id === product.id` — as this used to — never matches the
  // logged-in shape, so the qty stepper below never showed for a real
  // (server-backed) cart, only ever the plain "Add to Cart" button.
  const inCart = activeCart.find(i => i.productId === product.id || i.id === product.id);

  const handleAdd = async (e) => {
    e.stopPropagation();
    try {
      await addToCart({
        id: product.id, type: 'catalog',
        nameEn: product.nameEn, nameHi: product.nameHi,
        price: product.price, unitEn: product.unitEn, unitHi: product.unitHi,
        image: product.image
      });
    } catch (err) {
      alert(lang === 'en' ? 'Failed to add to cart. Please try again.' : 'कार्ट में जोड़ने में विफल। कृपया पुनः प्रयास करें।');
    }
  };

  const handleMinus = async (e) => {
    e.stopPropagation();
    if (inCart) {
      try {
        await updateQty(inCart.id, inCart.type, inCart.qty - 1);
      } catch (err) {
        alert(lang === 'en' ? 'Failed to update quantity.' : 'मात्रा अपडेट करने में विफल।');
      }
    }
  };

  return (
    <div
      onClick={onClick}
      data-testid="product-card"
      className="bg-white rounded-xl border border-slate-200 overflow-hidden cursor-pointer flex flex-col transition-all hover:shadow-md hover:border-[#0B5ED7]"
    >
      {/* Image */}
      <div className="relative h-[140px] md:h-[160px] bg-slate-50 overflow-hidden border-b border-slate-100">
        <img
          src={product.image}
          alt={name}
          className="w-full h-full object-cover mix-blend-multiply"
          loading="lazy"
        />
        {/* Out of stock overlay */}
        {!product.inStock && (
          <div className="absolute inset-0 bg-white/80 flex items-center justify-center backdrop-blur-[1px]">
            <span className="bg-slate-800 text-white px-3 py-1 rounded text-xs font-bold shadow-sm">
              {lang === 'en' ? 'Out of Stock' : 'स्टॉक नहीं'}
            </span>
          </div>
        )}
        {/* Min order badge */}
        {product.minOrder > 1 && product.inStock && (
          <div className="absolute top-2 left-2 bg-white/90 backdrop-blur-sm px-2 py-0.5 rounded text-[10px] font-bold text-slate-700 border border-slate-200 shadow-sm">
            Min {product.minOrder}
          </div>
        )}
        {/* Brand badge */}
        {product.brand && product.brand !== 'Generic' && (
          <div className="absolute top-2 right-2 bg-slate-800/90 backdrop-blur-sm px-2 py-0.5 rounded text-[10px] font-bold text-white shadow-sm">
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
              className={`w-full h-10 text-xs font-bold rounded-lg shadow-sm ${product.inStock ? 'bg-[#0B5ED7] hover:bg-[#083B8A] text-white' : 'bg-slate-100 text-slate-400'}`}
            >
              {product.inStock ? `+ ${lang === 'en' ? 'Add to Cart' : 'कार्ट में जोड़ें'}` : (lang === 'en' ? 'Unavailable' : 'अनुपलब्ध')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
