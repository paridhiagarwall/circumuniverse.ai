import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import LeadTimeNote from '../components/LeadTimeNote';
import { useCart } from '../contexts/CartContext';
import { apiFetch } from '../lib/api';
import { Button } from '../components/ui/Button';
import Card from '../components/ui/Card';
import { Plus, Minus, CheckCircle2, AlertCircle, ArrowRight, Package, ClipboardList, Sparkles, Heart } from 'lucide-react';
import { useState, useEffect } from 'react';
import { recordProductView } from '../lib/recentlyViewed';
import ProductCard from '../components/ui/ProductCard';
import SectionHeader from '../components/ui/SectionHeader';
import ProductReviews from '../components/ProductReviews';
import { useLang } from '../lib/i18n';

const RELATED_LIMIT = 4;

export default function ProductDetails() {
  const { t, tf } = useLang();
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { addToCart, updateQty, cart } = useCart();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [related, setRelated] = useState([]);
  const [saved, setSaved] = useState(false);
  // Quantity price breaks (issue #107); empty when the product has none.
  const [tiers, setTiers] = useState([]);
  useEffect(() => {
    apiFetch(`/products/${id}/price-tiers`).then((d) => setTiers(d.tiers || [])).catch(() => setTiers([]));
  }, [id]);

  const goSignIn = () => navigate('/auth', { state: { from: location } });

  useEffect(() => {
    if (!user) return;
    apiFetch('/wishlist')
      .then((items) => setSaved(items.some((i) => i.productId === id)))
      .catch(() => setSaved(false));
  }, [id, user]);

  const toggleSaved = async () => {
    if (!user) { goSignIn(); return; }
    const next = !saved;
    setSaved(next);
    try {
      if (next) await apiFetch('/wishlist', { method: 'POST', body: JSON.stringify({ productId: id }) });
      else await apiFetch(`/wishlist/${id}`, { method: 'DELETE' });
    } catch {
      setSaved(!next);
    }
  };

  useEffect(() => {
    async function fetchProduct() {
      try {
        const data = await apiFetch(`/products/${id}`);
        setProduct(data);
        // Only after a confirmed, real product — never records a 404/failed id.
        recordProductView(data.id);
      } catch (err) {
        console.error(err);
        setError(true);
      } finally {
        setLoading(false);
      }
    }
    fetchProduct();
  }, [id]);

  // Same subcategory, current product excluded — a real relevance signal
  // (same subcategory), not "same category" (too broad) or a client-side
  // guess. Fetches one extra so excluding the current product (which is
  // always in its own subcategory's list) still leaves a full row when
  // there's enough inventory.
  useEffect(() => {
    if (!product?.subcategoryId) { setRelated([]); return; }
    let cancelled = false;
    apiFetch(`/products?subcategory=${product.subcategoryId}&pageSize=${RELATED_LIMIT + 1}`)
      .then(data => {
        if (cancelled) return;
        setRelated((data.products || []).filter(p => p.id !== product.id).slice(0, RELATED_LIMIT));
      })
      .catch(() => { if (!cancelled) setRelated([]); });
    return () => { cancelled = true; };
  }, [product?.id, product?.subcategoryId]);

  if (loading) return <div className="p-12 text-center text-slate-500">{t('Loading product details...')}</div>;
  if (error || !product) return <div className="p-12 text-center text-slate-500 font-medium">{t('Product not found')}</div>;

  const name = tf(product, 'name');
  const desc = tf(product, 'details');
  const unit = tf(product, 'unit');
  // See ProductCard.jsx for why this can't just be `i.id === product.id` —
  // the persisted (logged-in) cart shape keys the product on `.productId`,
  // not `.id`.
  const inCart = cart.find(i => i.productId === product.id || i.id === product.id);

  const handleAdd = async () => {
    if (!user) { goSignIn(); return; }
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

  // Mirrors ProductCard's own quantity stepper (catalogue/home) — this page's
  // Add to Cart button previously stayed a static "+ Add to Cart" forever,
  // even once the product was already in cart, unlike every other entry
  // point into the same action.
  const handleMinus = async () => {
    if (!inCart) return;
    try {
      await updateQty(inCart.id, inCart.type, inCart.qty - 1);
    } catch (err) {
      alert('Failed to update quantity.');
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
          <div className="absolute inset-0 bg-white/70 backdrop-blur-xs flex items-center justify-center">
            <span className="text-white font-bold text-lg bg-slate-800 px-6 py-2 rounded-lg shadow-lg">
              {product.type === 'service' ? t('Not Currently Offered') : t('Out of Stock')}
            </span>
          </div>
        )}

        {/* Badges */}
        <div className="absolute top-4 left-4 flex flex-col gap-2">
          {product.type === 'service' && (
            <span className="bg-white/90 backdrop-blur-xs text-slate-800 px-3 py-1 rounded-md text-xs font-bold border border-slate-200 shadow-xs">
              {t('Service')}
            </span>
          )}
          {product.brand && product.brand !== 'Generic' && (
            <span className="bg-white/90 backdrop-blur-xs text-slate-800 px-3 py-1 rounded-md text-xs font-bold border border-slate-200 shadow-xs">
              {product.brand}
            </span>
          )}
        </div>

      </div>

      {/* Title & Price */}
      <div className="mb-6">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mb-2 leading-tight md:leading-9 tracking-tight">
            {name}
          </h1>
          <button
            onClick={toggleSaved}
            aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
            aria-pressed={saved}
            className="shrink-0 p-2 rounded-full border border-slate-200 hover:border-primary transition-colors"
          >
            <Heart className={`h-5 w-5 ${saved ? 'fill-red-500 text-red-500' : 'text-slate-400'}`} />
          </button>
        </div>
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="text-3xl font-extrabold text-primary-hover">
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
          {t('Price includes standard taxes')}
        </p>
        {tiers.length > 0 && (
          <div className="mt-3 bg-primary-tint border border-slate-200 rounded-lg p-3 text-sm" data-testid="price-breaks">
            <p className="font-bold text-slate-800 mt-0 mb-1">{t('Buy more, pay less')}</p>
            {tiers.map((t) => (
              <p key={t.minQty} className="m-0 text-slate-700">{t.minQty}+ {unit}: <strong>₹{t.unitPrice.toLocaleString('en-IN')}</strong> {t('each')}</p>
            ))}
          </div>
        )}
        <LeadTimeNote className="mt-1" />
        {product.sku && (
          <p className="text-xs text-slate-400 mt-1">
            {t('SKU')}: {product.sku}
          </p>
        )}
      </div>

      {/* Alerts */}
      {product.minOrder > 1 && (
        <div className="flex items-center gap-3 bg-amber-50/50 border border-amber-200 px-4 py-3 rounded-xl mb-6 shadow-xs">
          <AlertCircle className="h-5 w-5 text-amber-600 shrink-0" />
          <span className="text-sm text-amber-900 font-medium">
            {`Minimum order quantity: ${product.minOrder} ${unit}`}
          </span>
        </div>
      )}

      {/* In-cart indicator */}
      {inCart && (
        <div className="flex justify-between items-center bg-[#F0FDF4] border border-[#BBF7D0] px-4 py-3 rounded-xl mb-6 shadow-xs">
          <div className="flex items-center gap-2 text-[#16A34A]">
            <CheckCircle2 className="h-5 w-5" />
            <span className="font-semibold text-sm">
              {inCart.qty} {unit} {t('added to your cart')}
            </span>
          </div>
          <Button variant="link" onClick={() => navigate('/cart')} className="text-[#15803D] font-bold text-sm p-0 h-auto flex items-center gap-1">
            {t('View Cart')} <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Description */}
      <Card className="p-5 mb-8">
        <h3 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
          <Package className="h-5 w-5 text-slate-400" />
          {t('Product Details')}
        </h3>
        <p className="text-slate-600 leading-relaxed text-sm m-0">
          {desc || ('No detailed description available for this product.')}
        </p>
      </Card>

      {/* Specifications — only renders when the product actually has
          ProductSpec rows; most products don't yet, so this stays hidden
          rather than showing an empty section. */}
      {product.specs?.length > 0 && (
        <Card className="p-5 mb-8">
          <h3 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-slate-400" />
            {t('Specifications')}
          </h3>
          <div className="divide-y divide-slate-100">
            {product.specs.map(spec => (
              <div key={spec.id} className="flex justify-between gap-4 py-2 text-sm">
                <span className="text-slate-500">{spec.keyEn}</span>
                <span className="text-slate-900 font-medium text-right">{spec.valEn}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {user && <ProductReviews productId={id} />}

      {/* Related Products — same subcategory, current product excluded. */}
      {related.length > 0 && (
        <div className="mb-8">
          <SectionHeader title={t('You May Also Like')} icon={Sparkles} iconBgClass="bg-primary-tint" iconColorClass="text-primary" />
          <div className="grid-cols-responsive">
            {related.map(p => (
              <ProductCard key={p.id} product={p} onClick={() => navigate(`/product/${p.id}`)} />
            ))}
          </div>
        </div>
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
            className="flex-1 font-bold h-12 md:h-14 rounded-xl shadow-md transition-all bg-cta hover:bg-cta-hover text-cta-foreground border-transparent"
          >
            <Plus className="mr-2 h-5 w-5" />
            {product.inStock ? (t('Add to Cart')) : (product.type === 'service' ? t('Not Currently Offered') : t('Out of Stock'))}
          </Button>
        )}
      </div>

      {/* Spacer for mobile bottom fixed button and nav */}
      <div className="h-24 md:hidden" />
    </>
  );
}
