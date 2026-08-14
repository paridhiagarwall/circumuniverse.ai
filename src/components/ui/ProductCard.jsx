import { useLang } from '../../contexts/LangContext';
import { useCart } from '../../contexts/CartContext';
import { Plus, Minus } from 'lucide-react';
import { Button } from './Button';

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
      className="bg-card rounded-md border border-border overflow-hidden cursor-pointer flex flex-col transition-colors hover:border-foreground"
    >
      {/* Image */}
      <div className="relative h-[140px] bg-muted overflow-hidden">
        <img
          src={product.image}
          alt={name}
          className="w-full h-full object-cover"
          loading="lazy"
        />
        {/* Out of stock overlay */}
        {!product.inStock && (
          <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
            <span className="bg-foreground text-background px-2 py-1 rounded-sm text-xs font-bold">
              {lang === 'en' ? 'Out of Stock' : 'स्टॉक नहीं'}
            </span>
          </div>
        )}
        {/* Min order badge */}
        {product.minOrder > 1 && product.inStock && (
          <div className="absolute top-2 left-2 bg-background px-2 py-1 rounded-sm text-[11px] font-extrabold text-foreground border border-border">
            Min {product.minOrder}
          </div>
        )}
        {/* Brand badge */}
        {product.brand && product.brand !== 'Generic' && (
          <div className="absolute top-2 right-2 bg-foreground px-2 py-1 rounded-sm text-[11px] font-extrabold text-background">
            {product.brand}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-2.5 pb-3 flex flex-col flex-1 gap-1">
        <h3 className="text-sm font-semibold text-foreground leading-snug m-0 line-clamp-2">
          {name}
        </h3>

        <div className="flex items-baseline gap-1 mt-0.5">
          <span className="font-extrabold text-base text-foreground">
            ₹{product.price.toLocaleString('en-IN')}
          </span>
          <span className="text-xs text-muted-foreground">/ {unit}</span>
        </div>

        {/* Add to Cart */}
        <div className="mt-auto pt-2" onClick={e => e.stopPropagation()}>
          {inCart ? (
            <div className="flex items-center justify-between bg-muted border border-foreground rounded-sm p-1">
              <Button variant="ghost" size="icon" className="h-6 w-6 text-foreground" onClick={(e) => { e.stopPropagation(); /* TODO: handle remove */ }}>
                <Minus className="h-3 w-3" />
              </Button>
              <span className="font-bold text-sm text-foreground">{inCart.qty}</span>
              <Button variant="ghost" size="icon" className="h-6 w-6 text-foreground" onClick={handleAdd}>
                <Plus className="h-3 w-3" />
              </Button>
            </div>
          ) : (
            <Button
              onClick={handleAdd}
              disabled={!product.inStock}
              variant={product.inStock ? "default" : "outline"}
              className="w-full h-8 text-xs font-bold"
            >
              {product.inStock ? `+ ${t('add')}` : (lang === 'en' ? 'Unavailable' : 'अनुपलब्ध')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
