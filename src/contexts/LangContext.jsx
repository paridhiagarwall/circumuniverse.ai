import { createContext, useState, useContext } from 'react';

const LangContext = createContext();

const dictionary = {
  en: {
    home: 'Home',
    catalogue: 'Catalogue',
    cart: 'Cart',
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
    cart: 'कार्ट',
    orders: 'मेरे ऑर्डर',
    help: 'मदद',
    search: 'प्रोडक्ट खोजें...',
    categories: 'कैटेगरी',
    popularProducts: 'लोकप्रिय प्रोडक्ट',
    addToRequirement: 'ज़रूरत में जोड़ें',
    customRequirement: 'अपना सुझाव भेजें',
    tellUsWhatYouNeed: 'आपको क्या चाहिए, हमें बताएं',
    checkout: 'चेकआउट',
    totalItems: 'टोटल आइटम',
    estimatedTotal: 'एस्टिमेटेड टोटल',
    placeOrder: 'ऑर्डर करें',
    contactSupport: 'सपोर्ट से संपर्क करें',
    callUs: 'हमें कॉल करें',
    whatsappUs: 'हमें WhatsApp करें',
    language: 'भाषा',
    deliveryDetails: 'डिलीवरी डिटेल्स',
    name: 'पूरा नाम',
    mobile: 'मोबाइल नंबर',
    village: 'गांव/इलाका',
    district: 'ज़िला',
    state: 'राज्य',
    pincode: 'पिन कोड',
    address: 'पूरा पता',
    orderConfirmation: 'ऑर्डर कन्फर्म हो गया!',
    orderId: 'ऑर्डर ID',
    advancePayment: 'एडवांस पेमेंट',
    paymentPending: 'पेमेंट पेंडिंग है',
    invoice: 'इनवॉइस देखें',
    productDetails: 'प्रोडक्ट डिटेल्स',
    uploadImage: 'फोटो अपलोड करें (वैकल्पिक)',
    submitRequirement: 'अपना सुझाव भेजें',
    remove: 'हटाएं',
    price: 'कीमत',
    qty: 'मात्रा',
    add: 'जोड़ें',
    successMsg: 'आपका सुझाव भेज दिया गया है। हमारी टीम जल्द आपसे संपर्क करेगी।',
    emptyCart: 'आपकी ज़रूरत सूची खाली है।',
    startBrowsing: 'प्रोडक्ट देखें',
    viewDetails: 'डिटेल्स देखें'
  }
};

export function LangProvider({ children }) {
  const [lang, setLang] = useState(() => {
    return localStorage.getItem('sne_lang') || 'en';
  });

  const t = (key) => {
    return dictionary[lang][key] || key;
  };

  const toggleLang = () => {
    setLang(prev => {
      const newLang = prev === 'en' ? 'hi' : 'en';
      localStorage.setItem('sne_lang', newLang);
      return newLang;
    });
  };

  return (
    <LangContext.Provider value={{ lang, t, toggleLang }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
