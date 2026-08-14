import { useParams, useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import { products } from '../data/demo';
import { Button } from '../components/ui/Button';
import { Plus, CheckCircle2, MessageCircle, AlertCircle, ArrowRight } from 'lucide-react';
import { useState } from 'react';

export default function ProductDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lang, t } = useLang();
  const { addToCart, orderType, cart } = useCart();
  const [added, setAdded] = useState(false);

  const product = products.find(p => p.id === id);
  if (!product) return <div className="p-6">Product not found</div>;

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
    <div className="animate-in fade-in duration-500 max-w-3xl mx-auto pb-16">

      {/* Image */}
      <div className="w-full h-[350px] bg-muted rounded-md overflow-hidden mb-6 relative border border-border">
        <img src={product.image} alt={name} className="w-full h-full object-cover" />
        {!product.inStock && (
          <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
            <span className="text-foreground font-bold text-xl bg-background px-4 py-2 rounded-sm border border-border">
              {lang === 'en' ? 'Out of Stock' : 'स्टॉक में नहीं'}
            </span>
          </div>
        )}
        <div className="absolute top-3 right-3 bg-foreground text-background px-3 py-1.5 rounded-sm text-xs font-extrabold">
          {orderType === 'now' ? '⚡ Order Now' : '🕐 Order Later'}
        </div>
      </div>

      {/* Title & Price */}
      <h1 className="text-3xl mb-1.5 font-black tracking-tight">{name}</h1>
      <p className="text-2xl font-black text-foreground mb-3">
        ₹{product.price.toLocaleString('en-IN')}
        <span className="text-lg font-semibold text-muted-foreground"> / {unit}</span>
      </p>

      {product.minOrder > 1 && (
        <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 px-3.5 py-2.5 rounded-md mb-5">
          <AlertCircle className="h-4 w-4 text-amber-600" />
          <span className="text-sm text-amber-800 font-semibold">
            {lang === 'en' ? `Minimum order: ${product.minOrder} ${unit}` : `न्यूनतम ऑर्डर: ${product.minOrder} ${unit}`}
          </span>
        </div>
      )}

      {/* In-cart indicator */}
      {inCart && (
        <div className="flex justify-between items-center bg-green-50 border border-green-200 px-4 py-3 rounded-md mb-4">
          <span className="text-green-700 font-bold text-sm">
            ✓ {inCart.qty} {unit} {lang === 'en' ? 'in your cart' : 'आपके कार्ट में'}
          </span>
          <Button variant="link" onClick={() => navigate('/cart')} className="text-green-700 font-extrabold text-sm flex items-center gap-1 p-0 h-auto">
            {lang === 'en' ? 'View Cart' : 'कार्ट देखें'} <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Description */}
      <div className="bg-card border border-border rounded-sm p-5 mb-7">
        <h3 className="mb-3 font-extrabold">{t('productDetails')}</h3>
        <p className="text-muted-foreground leading-relaxed m-0 text-sm">{desc}</p>
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-3">
        <Button
          size="lg"
          variant={added ? "secondary" : "default"}
          onClick={handleAdd}
          disabled={!product.inStock}
          className={`w-full font-bold ${added ? 'bg-green-600 text-white hover:bg-green-700' : ''}`}
        >
          {added ? <CheckCircle2 className="mr-2 h-5 w-5" /> : <Plus className="mr-2 h-5 w-5" />}
          {added
            ? (lang === 'en' ? 'Added to Cart!' : 'कार्ट में जुड़ गया!')
            : (product.inStock ? t('addToRequirement') : (lang === 'en' ? 'Out of Stock' : 'उपलब्ध नहीं'))
          }
        </Button>
        <Button size="lg" variant="outline" className="w-full font-bold">
          <MessageCircle className="mr-2 h-5 w-5" />
          {t('requestSample')}
        </Button>
      </div>
    </div>
  );
}
