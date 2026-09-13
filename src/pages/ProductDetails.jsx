import { useParams, useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import { apiFetch } from '../lib/api';
import { Button } from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Plus, Minus, CheckCircle2, AlertCircle, ArrowRight, Package, ClipboardList } from 'lucide-react';
import { useState, useEffect } from 'react';

export default function ProductDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lang, t } = useLang();
  const { addToCart, updateQty, orderType, cart } = useCart();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    async function fetchProduct() {
      try {
        const data = await apiFetch(`/products/${id}`);
        setProduct(data);
      } catch (err) {
        console.error(err);
        setError(true);
      } finally {
        setLoading(false);
      }
    }
    fetchProduct();
  }, [id]);

  if (loading) return <div className="p-12 text-center text-slate-500">Loading product details...</div>;
  if (error || !product) return <div className="p-12 text-center text-slate-500 font-medium">Product not found</div>;

  const name = lang === 'en' ? product.nameEn : product.nameHi;
  const desc = lang === 'en' ? product.detailsEn : product.detailsHi; // Map DB fields properly
  const unit = lang === 'en' ? product.unitEn : product.unitHi;
  // See ProductCard.jsx for why this can't just be `i.id === product.id` —
  // the persisted (logged-in) cart shape keys the product on `.productId`,
  // not `.id`.
  const inCart = cart.find(i => i.productId === product.id || i.id === product.id);

  const handleAdd = async () => {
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

  // Mirrors ProductCard's own quantity stepper (catalogue/home) — this page's
  // Add to Cart button previously stayed a static "+ Add to Cart" forever,
  // even once the product was already in cart, unlike every other entry
  // point into the same action.
  const handleMinus = async () => {
    if (!inCart) return;
    try {
      await updateQty(inCart.id, inCart.type, inCart.qty - 1);
    } catch (err) {
      alert(lang === 'en' ? 'Failed to update quantity.' : 'मात्रा अपडेट करने में विफल।');
    }
  };

  return (
    <>
      <div className="animate-in fade-in duration-300 max-w-3xl mx-auto pb-8">

      {/* Image Gallery */}
      <div className="w-full h-[320px] md:h-[420px] bg-slate-50 rounded-2xl overflow-hidden mb-6 relative border border-slate-200 flex items-center justify-center">
        <img src={product.image} alt={name} className="w-full h-full object-cover mix-blend-multiply" />
        
        {/* Status Overlay */}
        {!product.inStock && (
          <div className="absolute inset-0 bg-white/70 backdrop-blur-sm flex items-center justify-center">
            <span className="text-white font-bold text-lg bg-slate-800 px-6 py-2 rounded-lg shadow-lg">
              {lang === 'en' ? 'Out of Stock' : 'स्टॉक में नहीं'}
            </span>
          </div>
        )}
        
        {/* Badges */}
        <div className="absolute top-4 left-4 flex flex-col gap-2">
          {product.brand && product.brand !== 'Generic' && (
            <span className="bg-white/90 backdrop-blur-sm text-slate-800 px-3 py-1 rounded-md text-xs font-bold border border-slate-200 shadow-sm">
              {product.brand}
            </span>
          )}
        </div>

        <div className="absolute top-4 right-4 flex flex-col items-end gap-2">
          <span className={`px-3 py-1 rounded-md text-xs font-bold shadow-sm ${orderType === 'now' ? 'bg-[#0B5ED7] text-white' : 'bg-slate-800 text-white'}`}>
            {orderType === 'now' ? '⚡ ' + (lang === 'en' ? 'Fast Dispatch' : 'जल्दी भेजें') : '🕐 ' + (lang === 'en' ? 'Scheduled' : 'शेड्यूल किया')}
          </span>
        </div>
      </div>

      {/* Title & Price */}
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mb-2 leading-tight tracking-tight">
          {name}
        </h1>
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="text-3xl font-extrabold text-[#083B8A]">
            ₹{product.price.toLocaleString('en-IN')}
          </span>
          {product.mrp > product.price && (
            <span className="text-lg text-slate-400 line-through">₹{product.mrp.toLocaleString('en-IN')}</span>
          )}
          <span className="text-base font-semibold text-slate-500">
            / {unit}
          </span>
        </div>
        <p className="text-sm text-slate-500 mt-2 flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-green-500 inline-block" />
          {lang === 'en' ? 'Price includes standard taxes' : 'कीमत में टैक्स शामिल हैं'}
        </p>
        {product.sku && (
          <p className="text-xs text-slate-400 mt-1">
            {lang === 'en' ? 'SKU' : 'SKU'}: {product.sku}
          </p>
        )}
      </div>

      {/* Alerts */}
      {product.minOrder > 1 && (
        <div className="flex items-center gap-3 bg-amber-50/50 border border-amber-200 px-4 py-3 rounded-xl mb-6 shadow-sm">
          <AlertCircle className="h-5 w-5 text-amber-600 shrink-0" />
          <span className="text-sm text-amber-900 font-medium">
            {lang === 'en' ? `Minimum order quantity: ${product.minOrder} ${unit}` : `न्यूनतम ऑर्डर मात्रा: ${product.minOrder} ${unit}`}
          </span>
        </div>
      )}

      {/* In-cart indicator */}
      {inCart && (
        <div className="flex justify-between items-center bg-[#F0FDF4] border border-[#BBF7D0] px-4 py-3 rounded-xl mb-6 shadow-sm">
          <div className="flex items-center gap-2 text-[#16A34A]">
            <CheckCircle2 className="h-5 w-5" />
            <span className="font-semibold text-sm">
              {inCart.qty} {unit} {lang === 'en' ? 'added to your cart' : 'आपके कार्ट में जुड़ गया'}
            </span>
          </div>
          <Button variant="link" onClick={() => navigate('/cart')} className="text-[#15803D] font-bold text-sm p-0 h-auto flex items-center gap-1">
            {lang === 'en' ? 'View Cart' : 'कार्ट देखें'} <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Description */}
      <Card className="p-5 mb-8">
        <h3 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
          <Package className="h-5 w-5 text-slate-400" />
          {t('productDetails')}
        </h3>
        <p className="text-slate-600 leading-relaxed text-sm m-0">
          {desc || (lang === 'en' ? 'No detailed description available for this product.' : 'इस उत्पाद के लिए कोई विस्तृत विवरण उपलब्ध नहीं है।')}
        </p>
      </Card>

      {/* Specifications — only renders when the product actually has
          ProductSpec rows; most products don't yet, so this stays hidden
          rather than showing an empty section. */}
      {product.specs?.length > 0 && (
        <Card className="p-5 mb-8">
          <h3 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-slate-400" />
            {lang === 'en' ? 'Specifications' : 'विनिर्देश'}
          </h3>
          <div className="divide-y divide-slate-100">
            {product.specs.map(spec => (
              <div key={spec.id} className="flex justify-between gap-4 py-2 text-sm">
                <span className="text-slate-500">{lang === 'en' ? spec.keyEn : (spec.keyHi || spec.keyEn)}</span>
                <span className="text-slate-900 font-medium text-right">{lang === 'en' ? spec.valEn : (spec.valHi || spec.valEn)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      </div>

      {/* Sticky Bottom Actions on Mobile, Regular on Desktop — deliberately a
          sibling of the animate-in wrapper above, not nested inside it. A
          transform (which "animate-in" applies) on an ANCESTOR of a
          position:fixed element creates a new containing block for it,
          breaking true viewport-fixed positioning — the bar would drift
          with the page instead of staying pinned above BottomNav on mobile.
          md:max-w-3xl md:mx-auto replicates the same width constraint for
          the md:relative desktop variant, now that it's no longer a
          descendant of the wrapper that provided it. */}
      <div className="fixed bottom-[64px] md:bottom-auto left-0 right-0 md:relative bg-white md:bg-transparent border-t border-slate-200 md:border-none p-4 md:p-0 z-40 flex flex-col md:flex-row gap-3 shadow-[0_-8px_16px_rgba(0,0,0,0.05)] md:shadow-none md:max-w-3xl md:mx-auto">
        {inCart ? (
          <div className="flex-1 flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl h-12 md:h-14 px-2">
            <Button variant="ghost" size="icon" className="h-9 w-9 md:h-10 md:w-10 text-slate-600 hover:text-slate-900" onClick={handleMinus}>
              <Minus className="h-5 w-5" />
            </Button>
            <span className="font-bold text-lg text-slate-900">{inCart.qty}</span>
            <Button variant="ghost" size="icon" className="h-9 w-9 md:h-10 md:w-10 text-slate-600 hover:text-slate-900" onClick={handleAdd}>
              <Plus className="h-5 w-5" />
            </Button>
          </div>
        ) : (
          <Button
            size="lg"
            onClick={handleAdd}
            disabled={!product.inStock}
            className="flex-1 font-bold h-12 md:h-14 rounded-xl shadow-md transition-all bg-[#0B5ED7] hover:bg-[#083B8A] text-white border-transparent"
          >
            <Plus className="mr-2 h-5 w-5" />
            {product.inStock ? (lang === 'en' ? 'Add to Cart' : 'कार्ट में जोड़ें') : (lang === 'en' ? 'Out of Stock' : 'स्टॉक में नहीं')}
          </Button>
        )}
      </div>

      {/* Spacer for mobile bottom fixed button and nav */}
      <div className="h-24 md:hidden" />
    </>
  );
}
