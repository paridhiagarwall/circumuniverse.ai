import { cartLineUnitPrice } from '../lib/pricing';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useCart } from '../contexts/CartContext';
import { apiFetch, openAttachment } from '../lib/api';
import { Button } from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Card from '../components/ui/Card';
import { Minus, Plus, Trash2, ArrowRight, ShoppingCart, PlusCircle, Package, Paperclip, MessageSquareText, Star } from 'lucide-react';
import ProductCard from '../components/ui/ProductCard';
import SectionHeader from '../components/ui/SectionHeader';
import { useLang } from '../lib/i18n';

const EMPTY_CART_POPULAR_LIMIT = 4;

export default function RequirementCart() {
  const { t, tf } = useLang();
  const { cart, updateQty, removeFromCart, getEstimatedTotal } = useCart();
  const navigate = useNavigate();

  // Only fetched once the cart is actually empty — no reason to spend a
  // request on it otherwise (issue #114: the empty-cart state didn't
  // surface popular products as a next action).
  const [popularProducts, setPopularProducts] = useState([]);
  useEffect(() => {
    if (cart.length > 0) return;
    let cancelled = false;
    apiFetch(`/products/popular-list?limit=${EMPTY_CART_POPULAR_LIMIT}`)
      .then(data => { if (!cancelled) setPopularProducts(data.products || []); })
      .catch(() => { if (!cancelled) setPopularProducts([]); });
    return () => { cancelled = true; };
  }, [cart.length]);

  const total = getEstimatedTotal();
  // A cart made entirely of custom/requirement items has no real priced order to
  // summarize — showing "Order Summary" / "Estimated Total ₹0" there reads as a
  // firm order when it's really just a request awaiting our team's verification.
  const isOnlyCustom = cart.length > 0 && cart.every(i => i.type === 'custom');

  const handleUpdateQty = async (id, type, newQty) => {
    try {
      await updateQty(id, type, newQty);
    } catch (err) {
      alert('Failed to update quantity.');
    }
  };

  const handleRemove = async (id, type) => {
    try {
      await removeFromCart(id, type);
    } catch (err) {
      alert('Failed to remove item.');
    }
  };

  if (cart.length === 0) {
    return (
      <EmptyState
        className="animate-in fade-in max-w-3xl mx-auto min-h-[60vh]"
        icon={ShoppingCart} iconBgClass="bg-white shadow-xs border border-slate-100" size="lg" titleAs="h1"
        title={t('Your requirement list is empty')}
        subtitle={t('Add products from our catalogue or submit a custom requirement.')}
      >
        <div className="flex flex-col sm:flex-row gap-3 w-full max-w-md mt-4">
          <Button className="flex-1 bg-cta hover:bg-cta-hover text-cta-foreground font-bold h-12 rounded-xl shadow-xs" onClick={() => navigate('/catalogue')}>
            {t('Browse Products')}
          </Button>
          <Button variant="outline" className="flex-1 h-12 rounded-xl border-slate-300 font-bold text-slate-700 bg-white hover:bg-slate-50 shadow-xs" onClick={() => navigate('/add-requirement')}>
            <PlusCircle className="w-4 h-4 mr-2" />
            {t('Submit Your Suggestion')}
          </Button>
        </div>

        {popularProducts.length > 0 && (
          <div className="w-full max-w-3xl mt-10 text-left">
            <SectionHeader title={t('Popular Products')} icon={Star} iconFill />
            <div className="grid-cols-responsive">
              {popularProducts.map(p => (
                <ProductCard key={p.id} product={p} onClick={() => navigate(`/product/${p.id}`)} />
              ))}
            </div>
          </div>
        )}
      </EmptyState>
    );
  }

  return (
    <div className="animate-in fade-in max-w-3xl mx-auto pb-16">
      <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mb-6">
        {t('Cart')}
      </h1>

      <div className="flex flex-col gap-3 mb-6">
        {cart.map((item, idx) => {
          const name = item.type === 'custom' ? (item.name || item.nameEn) : tf(item, 'name');
          const itemTotal = (cartLineUnitPrice(item) || 0) * item.qty;
          return (
            <Card variant="subtle" key={`${item.id}-${idx}`} className="p-3 md:p-4 flex gap-3 md:gap-4 items-start hover:border-primary transition-colors">
              {item.image ? (
                <img src={item.image} alt={name} className="w-16 h-16 md:w-20 md:h-20 rounded-lg object-cover bg-slate-50 border border-slate-100 shrink-0 mix-blend-multiply" />
              ) : (
                <div className="w-16 h-16 md:w-20 md:h-20 bg-slate-100 rounded-lg flex items-center justify-center shrink-0 text-slate-400">
                  <Package className="w-8 h-8" />
                </div>
              )}

              <div className="flex-1 min-w-0 flex flex-col justify-between h-full">
                <div>
                  <div className="flex justify-between gap-2 mb-1">
                    <h3 className="font-bold text-sm md:text-base text-slate-900 m-0 truncate-2">{name}</h3>
                    <button aria-label={t('Remove item')} onClick={() => handleRemove(item.id, item.type)} className="text-slate-400 hover:text-red-500 transition-colors shrink-0 p-1">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {item.type === 'custom' ? (
                    <div className="flex items-center flex-wrap gap-2 mb-2">
                      <span className="inline-block text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
                        {t('Submit Your Suggestion')}
                      </span>
                      {item.attachmentUrl && (
                        <a
                          href={item.attachmentUrl}
                          onClick={(e) => { e.preventDefault(); openAttachment(item.attachmentUrl); }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                          <Paperclip className="w-3 h-3" /> {t('View attachment')}
                        </a>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs md:text-sm text-slate-500 m-0 mb-2 font-medium">
                      ₹{cartLineUnitPrice(item)?.toLocaleString('en-IN')} / {tf(item, 'unit')}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between mt-auto">
                  <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
                    <button onClick={() => handleUpdateQty(item.id, item.type, item.qty - 1)} className="p-1.5 md:p-2 bg-slate-50 hover:bg-slate-100 text-slate-600 transition-colors">
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-8 text-center font-bold text-sm md:text-base text-slate-900">{item.qty}</span>
                    <button onClick={() => handleUpdateQty(item.id, item.type, item.qty + 1)} className="p-1.5 md:p-2 bg-slate-50 hover:bg-slate-100 text-slate-600 transition-colors">
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  {itemTotal > 0 && (
                    <span className="font-extrabold text-base md:text-lg text-slate-900">
                      ₹{itemTotal.toLocaleString('en-IN')}
                    </span>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Add more button */}
      <button onClick={() => navigate('/catalogue')} className="w-full p-3 md:p-4 border-2 border-dashed border-slate-300 rounded-xl text-slate-600 font-bold mb-6 hover:bg-slate-50 hover:border-primary hover:text-primary transition-all flex items-center justify-center gap-2 text-sm md:text-base">
        <PlusCircle className="w-5 h-5" /> {t('Add more products')}
      </button>

      {/* Order Summary — or, for an all-custom cart, a plain-language note that this
          is a request our team reviews, not a priced order. Order type (Order Now
          vs. Schedule for Later) and payment are chosen next, on Checkout. */}
      {isOnlyCustom ? (
        <Card className="p-5">
          <div className="flex items-start gap-3 mb-5">
            <div className="w-10 h-10 rounded-full bg-primary-tint flex items-center justify-center text-primary shrink-0">
              <MessageSquareText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 mb-1">
                {t('Thanks for adding your requirement!')}
              </h3>
              <p className="text-sm text-slate-500 leading-relaxed m-0">
                {t("Our team will review it and try to arrange the product as soon as possible. We'll reach out to you with next steps.")}
              </p>
            </div>
          </div>
          <Button className="w-full h-14 text-base font-bold bg-cta hover:bg-cta-hover text-cta-foreground rounded-xl shadow-md" onClick={() => navigate('/checkout')}>
            {t('Submit Your Suggestion')} <ArrowRight className="w-5 h-5 ml-2" />
          </Button>
        </Card>
      ) : (
        <Card className="p-5">
          <h3 className="font-bold text-lg text-slate-900 mb-4 pb-3 border-b border-slate-100">
            {t('Order Summary')}
          </h3>

          <div className="space-y-3 mb-4">
            {cart.map((item, idx) => {
              const name = item.type === 'custom' ? (item.name || item.nameEn) : tf(item, 'name');
              return (
                <div key={idx} className="flex justify-between text-sm">
                  <span className="text-slate-600 pr-4 truncate">{name} × {item.qty}</span>
                  <span className="font-semibold text-slate-900 shrink-0">{item.price ? `₹${(cartLineUnitPrice(item) * item.qty).toLocaleString('en-IN')}` : '--'}</span>
                </div>
              );
            })}
          </div>

          <div className="border-t border-slate-200 pt-4 mb-2 flex justify-between items-center">
            <span className="font-bold text-slate-900">{t('Estimated Total')}</span>
            <span className="font-black text-2xl text-primary-hover">₹{total.toLocaleString('en-IN')}</span>
          </div>

          <p className="text-xs text-slate-500 font-medium mb-6">
            {t('* Final price confirmed after sourcing')}
          </p>

          <Button className="w-full h-14 text-base font-bold bg-cta hover:bg-cta-hover text-cta-foreground rounded-xl shadow-md" onClick={() => navigate('/checkout')}>
            {t('Continue to Checkout')} <ArrowRight className="w-5 h-5 ml-2" />
          </Button>
        </Card>
      )}
    </div>
  );
}
