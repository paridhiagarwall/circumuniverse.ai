import { createContext, useState, useContext } from 'react';

const LangContext = createContext();

const dictionary = {
  en: {
    home: 'Home',
    catalogue: 'Catalogue',
    cart: 'Requirements',
    orders: 'My Orders',
    help: 'Help',
    search: 'Search products...',
    categories: 'Categories',
    popularProducts: 'Popular Products',
    addToRequirement: 'Add Requirement',
    customRequirement: 'Submit Your Suggestion',
    tellUsWhatYouNeed: 'Tell us what you need',
    checkout: 'Checkout',
    totalItems: 'Total Items',
    estimatedTotal: 'Estimated Total',
    placeOrder: 'Place Order',
    contactSupport: 'Contact Support',
    callUs: 'Call Us',
    whatsappUs: 'WhatsApp Us',
    language: 'Language',
    deliveryDetails: 'Delivery Details',
    name: 'Full Name',
    mobile: 'Mobile Number',
    village: 'Village/Locality',
    district: 'District',
    state: 'State',
    pincode: 'PIN Code',
    address: 'Full Address',
    orderConfirmation: 'Order Confirmed!',
    orderId: 'Order ID',
    advancePayment: 'Advance Payment',
    paymentPending: 'Payment Pending',
    invoice: 'View Invoice',
    productDetails: 'Product Details',
    requestSample: 'Request a Sample',
    uploadImage: 'Upload Image (Optional)',
    submitRequirement: 'Submit Your Suggestion',
    remove: 'Remove',
    price: 'Price',
    qty: 'Qty',
    add: 'Add',
    successMsg: 'Suggestion submitted successfully. Our team will contact you shortly.',
    emptyCart: 'Your requirement cart is empty.',
    startBrowsing: 'Start Browsing',
    viewDetails: 'View Details'
  },
  hi: {
    home: 'होम',
    catalogue: 'कैटलॉग',
    cart: 'ज़रूरतें',
    orders: 'मेरे ऑर्डर',
    help: 'मदद',
    search: 'उत्पाद खोजें...',
    categories: 'श्रेणियां',
    popularProducts: 'लोकप्रिय उत्पाद',
    addToRequirement: 'ज़रूरत में जोड़ें',
    customRequirement: 'अपना सुझाव भेजें',
    tellUsWhatYouNeed: 'आपको क्या चाहिए, हमें बताएं',
    checkout: 'चेकआउट',
    totalItems: 'कुल आइटम',
    estimatedTotal: 'अनुमानित कुल',
    placeOrder: 'ऑर्डर करें',
    contactSupport: 'सहायता से संपर्क करें',
    callUs: 'हमें कॉल करें',
    whatsappUs: 'हमें WhatsApp करें',
    language: 'भाषा',
    deliveryDetails: 'डिलीवरी विवरण',
    name: 'पूरा नाम',
    mobile: 'मोबाइल नंबर',
    village: 'गांव/मोहल्ला',
    district: 'ज़िला',
    state: 'राज्य',
    pincode: 'पिन कोड',
    address: 'पूरा पता',
    orderConfirmation: 'ऑर्डर पक्का हो गया!',
    orderId: 'ऑर्डर ID',
    advancePayment: 'अग्रिम भुगतान (Advance)',
    paymentPending: 'भुगतान बाकी है',
    invoice: 'बिल / इनवॉइस देखें',
    productDetails: 'उत्पाद विवरण',
    requestSample: 'सैंपल (नमूना) मांगें',
    uploadImage: 'फोटो अपलोड करें (वैकल्पिक)',
    submitRequirement: 'अपना सुझाव भेजें',
    remove: 'हटाएं',
    price: 'कीमत',
    qty: 'मात्रा',
    add: 'जोड़ें',
    successMsg: 'सुझाव सफलतापूर्वक जमा कर दिया गया है। हमारी टीम जल्द ही आपसे संपर्क करेगी।',
    emptyCart: 'आपकी ज़रूरत सूची खाली है।',
    startBrowsing: 'उत्पाद देखें',
    viewDetails: 'विवरण देखें'
  }
};

// Hindi is temporarily disabled — lang is pinned to 'en' regardless of any stored
// preference from before this change, and toggleLang is a no-op so nothing that
// still calls it can switch languages. Revert by restoring the localStorage-backed
// state and the real toggle below.
export function LangProvider({ children }) {
  const [lang] = useState('en');

  const t = (key) => {
    return dictionary[lang][key] || key;
  };

  const toggleLang = () => {};

  return (
    <LangContext.Provider value={{ lang, t, toggleLang }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
