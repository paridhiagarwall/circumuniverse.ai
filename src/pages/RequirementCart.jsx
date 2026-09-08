import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import { useCart } from '../contexts/CartContext';
import { Button } from '../components/ui/Button';
import { Minus, Plus, Trash2, ArrowRight, ShoppingCart, PlusCircle, Zap, Clock, Package, Paperclip, MessageSquareText } from 'lucide-react';

function CartTabContent({ items, cartType, lang, t, updateQty, removeFromCart, navigate, getEstimatedTotal }) {
  const total = getEstimatedTotal(cartType);
  // A tab made entirely of custom/requirement items has no real priced order to
  // summarize — showing "Order Summary" / "Estimated Total ₹0" there reads as a
  // firm order when it's really just a request awaiting our team's verification.
  const isOnlyCustom = items.length > 0 && items.every(i => i.type === 'custom');

  const handleUpdateQty = async (id, type, newQty) => {
    try {
      await updateQty(id, type, newQty, cartType);
    } catch (err) {
      alert(lang === 'en' ? 'Failed to update quantity.' : 'मात्रा अपडेट करने में विफल।');
    }
  };

  const handleRemove = async (id, type) => {
    try {
      await removeFromCart(id, type, cartType);
    } catch (err) {
      alert(lang === 'en' ? 'Failed to remove item.' : 'आइटम हटाने में विफल।');
    }
  };

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-4 text-center bg-white rounded-xl border border-slate-200 shadow-sm mt-4">
        <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-4">
          <ShoppingCart className="w-10 h-10 text-slate-300" />
        </div>
        <h3 className="text-xl font-bold text-slate-900 mb-2">
          {lang === 'en' ? 'Your requirement list is empty' : 'आपकी ज़रूरत सूची खाली है'}
        </h3>
        <p className="text-slate-500 mb-6 max-w-sm">
          {lang === 'en' ? 'Browse the catalogue to add products or submit a custom requirement.' : 'उत्पाद जोड़ने के लिए कैटलॉग देखें या कस्टम ज़रूरत सबमिट करें।'}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 w-full max-w-sm">
          <Button onClick={() => navigate('/catalogue')} className="flex-1 bg-[#0B5ED7] hover:bg-[#083B8A] text-white font-bold h-12 rounded-xl">
            {lang === 'en' ? 'Browse Products' : 'कैटलॉग देखें'}
          </Button>
          <Button variant="outline" onClick={() => navigate('/add-requirement')} className="flex-1 h-12 rounded-xl border-slate-300 font-bold text-slate-700 hover:bg-slate-50">
            <PlusCircle className="w-4 h-4 mr-2" />
            {lang === 'en' ? 'Submit Your Suggestion' : 'अपना सुझाव भेजें'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-3 mb-6 mt-4">
        {items.map((item, idx) => {
          const name = item.type === 'custom' ? (item.name || item.nameEn) : (lang === 'en' ? item.nameEn : item.nameHi);
          const itemTotal = (item.price || 0) * item.qty;
          return (
            <div key={`${item.id}-${idx}`} className="bg-white border border-slate-200 p-3 md:p-4 rounded-xl flex gap-3 md:gap-4 items-start shadow-sm hover:border-[#0B5ED7] transition-colors">
              {item.image ? (
                <img src={item.image} alt={name} className="w-16 h-16 md:w-20 md:h-20 rounded-lg object-cover bg-slate-50 border border-slate-100 flex-shrink-0 mix-blend-multiply" />
              ) : (
                <div className="w-16 h-16 md:w-20 md:h-20 bg-slate-100 rounded-lg flex items-center justify-center flex-shrink-0 text-slate-400">
                  <Package className="w-8 h-8" />
                </div>
              )}
              
              <div className="flex-1 min-w-0 flex flex-col justify-between h-full">
                <div>
                  <div className="flex justify-between gap-2 mb-1">
                    <h3 className="font-bold text-sm md:text-base text-slate-900 m-0 truncate-2">{name}</h3>
                    <button aria-label="Remove item" onClick={() => handleRemove(item.id, item.type)} className="text-slate-400 hover:text-red-500 transition-colors shrink-0 p-1">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  
                  {item.type === 'custom' ? (
                    <div className="flex items-center flex-wrap gap-2 mb-2">
                      <span className="inline-block text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
                        {lang === 'en' ? 'Submit Your Suggestion' : 'अपना सुझाव भेजें'}
                      </span>
                      {item.attachmentUrl && (
                        <a
                          href={item.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5ED7] hover:underline"
                        >
                          <Paperclip className="w-3 h-3" /> {lang === 'en' ? 'View attachment' : 'अटैचमेंट देखें'}
                        </a>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs md:text-sm text-slate-500 m-0 mb-2 font-medium">
                      ₹{item.price?.toLocaleString('en-IN')} / {lang === 'en' ? item.unitEn : item.unitHi}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between mt-auto">
                  <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white shadow-sm">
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
            </div>
          );
        })}
      </div>

      {/* Add more button */}
      <button onClick={() => navigate('/catalogue')} className="w-full p-3 md:p-4 border-2 border-dashed border-slate-300 rounded-xl text-slate-600 font-bold mb-6 hover:bg-slate-50 hover:border-[#0B5ED7] hover:text-[#0B5ED7] transition-all flex items-center justify-center gap-2 text-sm md:text-base">
        <PlusCircle className="w-5 h-5" /> {lang === 'en' ? 'Add more products' : 'और उत्पाद जोड़ें'}
      </button>

      {/* Order Summary — or, for an all-custom tab, a plain-language note that this
          is a request our team reviews, not a priced order. */}
      {isOnlyCustom ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-start gap-3 mb-5">
            <div className="w-10 h-10 rounded-full bg-[#EFF6FF] flex items-center justify-center text-[#0B5ED7] shrink-0">
              <MessageSquareText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 mb-1">
                {lang === 'en' ? 'Thanks for adding your requirement!' : 'आपकी ज़रूरत जोड़ने के लिए धन्यवाद!'}
              </h3>
              <p className="text-sm text-slate-500 leading-relaxed m-0">
                {lang === 'en'
                  ? "Our team will review it and try to arrange the product as soon as possible. We'll reach out to you with next steps."
                  : 'हमारी टीम इसकी समीक्षा करेगी और जल्द से जल्द उत्पाद उपलब्ध कराने की कोशिश करेगी। हम आपसे जल्द संपर्क करेंगे।'}
              </p>
            </div>
          </div>
          <Button className="w-full h-14 text-base font-bold bg-[#0B5ED7] hover:bg-[#083B8A] text-white rounded-xl shadow-md" onClick={() => navigate('/checkout')}>
            {lang === 'en' ? 'Submit Your Suggestion' : 'अपना सुझाव भेजें'} <ArrowRight className="w-5 h-5 ml-2" />
          </Button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h3 className="font-bold text-lg text-slate-900 mb-4 pb-3 border-b border-slate-100">
            {lang === 'en' ? 'Order Summary' : 'ऑर्डर सारांश'}
          </h3>

          <div className="space-y-3 mb-4">
            {items.map((item, idx) => {
              const name = item.type === 'custom' ? (item.name || item.nameEn) : (lang === 'en' ? item.nameEn : item.nameHi);
              return (
                <div key={idx} className="flex justify-between text-sm">
                  <span className="text-slate-600 pr-4 truncate">{name} × {item.qty}</span>
                  <span className="font-semibold text-slate-900 shrink-0">{item.price ? `₹${(item.price * item.qty).toLocaleString('en-IN')}` : '--'}</span>
                </div>
              );
            })}
          </div>

          <div className="border-t border-slate-200 pt-4 mb-2 flex justify-between items-center">
            <span className="font-bold text-slate-900">{t('estimatedTotal')}</span>
            <span className="font-black text-2xl text-[#083B8A]">₹{total.toLocaleString('en-IN')}</span>
          </div>

          <p className="text-xs text-slate-500 font-medium mb-6">
            {lang === 'en' ? '* Final price confirmed after sourcing' : '* सोर्सिंग के बाद अंतिम कीमत तय होगी'}
          </p>

          <Button className="w-full h-14 text-base font-bold bg-[#0B5ED7] hover:bg-[#083B8A] text-white rounded-xl shadow-md" onClick={() => navigate('/checkout')}>
            {lang === 'en' ? 'Continue to Checkout' : 'चेकआउट करें'} <ArrowRight className="w-5 h-5 ml-2" />
          </Button>
        </div>
      )}
    </>
  );
}

export default function RequirementCart() {
  const { lang, t } = useLang();
  const { nowCart, laterCart, updateQty, removeFromCart, getEstimatedTotal, nowCartCount, laterCartCount } = useCart();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('now');

  const totalItems = nowCartCount + laterCartCount;
  // "Fast Dispatch vs Scheduled" is a real choice only for actual product orders —
  // meaningless noise when the whole cart is just custom requirements sitting in a
  // single bucket, so the switcher (and the tab it'd otherwise force you to pick) is
  // hidden for that case and the one non-empty bucket is shown directly.
  const wholeCartOnlyCustom = totalItems > 0 && [...nowCart, ...laterCart].every(i => i.type === 'custom');
  const showTabSwitcher = !(wholeCartOnlyCustom && (nowCartCount === 0 || laterCartCount === 0));
  const effectiveActiveTab = showTabSwitcher ? activeTab : (nowCartCount > 0 ? 'now' : 'later');
  const activeItems = effectiveActiveTab === 'now' ? nowCart : laterCart;
  const isActiveTabOnlyCustom = activeItems.length > 0 && activeItems.every(i => i.type === 'custom');

  if (totalItems === 0) {
    return (
      <div className="animate-in fade-in max-w-3xl mx-auto flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <div className="w-24 h-24 bg-white shadow-sm border border-slate-100 rounded-full flex items-center justify-center mb-6">
          <ShoppingCart className="w-12 h-12 text-slate-300" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 mb-2">
          {lang === 'en' ? 'Your requirement list is empty' : 'आपकी ज़रूरत सूची खाली है'}
        </h1>
        <p className="text-slate-500 mb-8 max-w-md">
          {lang === 'en' ? 'Add products from our catalogue or submit a custom requirement.' : 'कैटलॉग से उत्पाद जोड़ें या अपनी ज़रूरत बताएं।'}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 w-full max-w-md">
          <Button className="flex-1 bg-[#0B5ED7] hover:bg-[#083B8A] text-white font-bold h-12 rounded-xl shadow-sm" onClick={() => navigate('/catalogue')}>
            {lang === 'en' ? 'Browse Products' : 'कैटलॉग देखें'}
          </Button>
          <Button variant="outline" className="flex-1 h-12 rounded-xl border-slate-300 font-bold text-slate-700 bg-white hover:bg-slate-50 shadow-sm" onClick={() => navigate('/add-requirement')}>
            <PlusCircle className="w-4 h-4 mr-2" />
            {lang === 'en' ? 'Submit Your Suggestion' : 'अपना सुझाव भेजें'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-in fade-in max-w-3xl mx-auto pb-16">
      <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mb-6">
        {lang === 'en' ? 'Your Requirements' : 'आपकी ज़रूरतें'}
      </h1>

      {/* Tab Switcher */}
      {showTabSwitcher && (
        <div className="flex bg-slate-100 p-1 rounded-xl mb-6 border border-slate-200">
          {[
            { key: 'now', icon: Zap, labelEn: `Fast Dispatch (${nowCartCount})`, labelHi: `जल्दी भेजें (${nowCartCount})` },
            { key: 'later', icon: Clock, labelEn: `Scheduled (${laterCartCount})`, labelHi: `शेड्यूल किया (${laterCartCount})` }
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)} className={`
                flex-1 py-2.5 rounded-xl flex items-center justify-center gap-2 text-sm font-bold transition-all duration-200 ease-in-out
                ${isActive ? 'bg-[#0B5ED7] text-white shadow-sm hover:bg-[#0B5ED7] hover:text-white' : 'bg-transparent text-slate-600 hover:bg-[#0B5ED7] hover:text-white'}
              `}>
                <Icon className="w-4 h-4" /> {lang === 'en' ? tab.labelEn : tab.labelHi}
              </button>
            )
          })}
        </div>
      )}

      {/* Tab Info Message */}
      <div className={`flex items-start gap-3 p-3.5 rounded-xl border mb-6 text-sm font-medium ${
        effectiveActiveTab === 'now' ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]' : 'bg-slate-50 border-slate-200 text-slate-600'
      }`}>
        <div className="mt-0.5">
          {effectiveActiveTab === 'now' ? <Zap className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
        </div>
        <div>
          {isActiveTabOnlyCustom
            ? (lang === 'en'
                ? "This is a request, not an order — we'll review it and follow up."
                : 'यह एक अनुरोध है, ऑर्डर नहीं — हम इसकी समीक्षा कर आपसे संपर्क करेंगे।')
            : effectiveActiveTab === 'now'
              ? (lang === 'en' ? 'Items here will be dispatched immediately after order confirmation.' : 'ऑर्डर पुष्टि के बाद इन आइटमों को तुरंत भेजा जाएगा।')
              : (lang === 'en' ? 'Items here are saved for a future scheduled delivery date.' : 'ये आइटम भविष्य की डिलीवरी तारीख के लिए सहेजे गए हैं।')}
        </div>
      </div>

      <CartTabContent
        items={activeItems}
        cartType={effectiveActiveTab}
        lang={lang} t={t}
        updateQty={updateQty}
        removeFromCart={removeFromCart}
        navigate={navigate}
        getEstimatedTotal={getEstimatedTotal}
      />
    </div>
  );
}
