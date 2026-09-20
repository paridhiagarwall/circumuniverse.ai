import { useNavigate } from 'react-router-dom';
import { useLang } from '../contexts/LangContext';
import {
  Search, PlusCircle, ClipboardList, FileCheck2, Truck, MessageSquareText,
  PhoneCall, MessageCircle, ArrowLeft, PackageCheck, FileText, HelpCircle, MapPin
} from 'lucide-react';

// Every route, status label, and payment method referenced below is verified
// against the live app (src/App.jsx routes; backend/models/Order.js and
// Quotation.js status vocab; the quotation flow in orderController.js /
// quotationController.js; the payment options and phone/WhatsApp numbers in
// src/pages/Help.jsx; the Edit Profile fields in src/pages/AccountSettings.jsx).
// Nothing here describes a step or status that doesn't exist in the code —
// if the app changes, this page needs to change with it.

const steps = [
  { icon: Search, titleEn: 'Browse', titleHi: 'खोजें', bodyEn: 'Search from Home, or open a category from Home or the Catalogue page.', bodyHi: 'होम से खोजें, या होम/कैटलॉग से कोई श्रेणी खोलें।' },
  { icon: PlusCircle, titleEn: 'Add to Requirement', titleHi: 'ज़रूरत में जोड़ें', bodyEn: 'Add products to your requirement cart from their card or product page.', bodyHi: 'प्रोडक्ट कार्ड या पेज से अपनी ज़रूरत सूची में जोड़ें।' },
  { icon: ClipboardList, titleEn: 'Review', titleHi: 'चेक करें', bodyEn: 'Check items and quantities in your cart — tap the Cart icon in the header, or use "View Cart" after adding a product.', bodyHi: 'अपनी कार्ट में आइटम और मात्रा जांचें — हेडर में कार्ट आइकन पर टैप करें, या प्रोडक्ट जोड़ने के बाद "कार्ट देखें" का उपयोग करें।' },
  { icon: FileCheck2, titleEn: 'Confirm', titleHi: 'कन्फर्म करें', bodyEn: 'At Checkout, choose Order Now or Schedule for Later, fill delivery details, and place the order.', bodyHi: 'चेकआउट पर "अभी ऑर्डर करें" या "बाद के लिए शेड्यूल करें" चुनें, डिलीवरी विवरण भरें और ऑर्डर करें।' },
  { icon: Truck, titleEn: 'Track', titleHi: 'ट्रैक करें', bodyEn: 'Follow your order in My Orders — each order has a real-time tracking timeline.', bodyHi: 'मेरे ऑर्डर में अपना ऑर्डर देखें — हर ऑर्डर में रियल-टाइम ट्रैकिंग है।' },
];

// Matches the two order-type options offered at Checkout.jsx (chosen there,
// not before — the requirement cart is one combined list). Payment amount is
// a direct, non-optional consequence of the order type, not a separate pick.
const paymentMethods = [
  { en: 'Order Now — Full Payment', hi: 'अभी ऑर्डर करें — पूरा पेमेंट', descEn: 'Pay 100% of the order total now via Razorpay (UPI/cards/netbanking). Dispatched immediately.', descHi: 'Razorpay (UPI/कार्ड/नेटबैंकिंग) के ज़रिए अभी ऑर्डर की पूरी राशि का पेमेंट करें। तुरंत डिस्पैच होगा।' },
  { en: 'Schedule for Later — Advance Payment', hi: 'बाद के लिए शेड्यूल करें — अग्रिम पेमेंट', descEn: 'Pick a dispatch date (the day we ship your order, not necessarily your delivery date). Pay a mandatory 20% advance now; pay the remaining 80% any time before the dispatch date — your order won\'t be dispatched until it\'s fully paid.', descHi: 'डिस्पैच तारीख चुनें (जिस दिन हम ऑर्डर भेजते हैं, ज़रूरी नहीं कि डिलीवरी तारीख हो)। अभी ज़रूरी 20% अग्रिम पेमेंट करें; डिस्पैच तारीख से पहले किसी भी समय शेष 80% पेमेंट करें — पूरा पेमेंट होने तक ऑर्डर डिस्पैच नहीं होगा।' },
];

const orderStatuses = [
  { en: 'Pending', hi: 'पेंडिंग', descEn: 'Order placed, not yet taken up for processing.', descHi: 'ऑर्डर हो गया, अभी प्रोसेसिंग शुरू नहीं हुई।' },
  { en: 'Processing', hi: 'प्रोसेसिंग में', descEn: 'Being prepared for dispatch.', descHi: 'डिस्पैच के लिए तैयार किया जा रहा है।' },
  { en: 'Dispatched', hi: 'भेज दिया गया', descEn: 'On its way to you.', descHi: 'आपकी ओर भेजा जा चुका है।' },
  { en: 'Delivered', hi: 'डिलीवर हो गया', descEn: 'Order has been delivered.', descHi: 'ऑर्डर डिलीवर हो गया है।' },
  { en: 'Cancelled', hi: 'रद्द', descEn: 'Order was cancelled.', descHi: 'ऑर्डर रद्द कर दिया गया।' },
  { en: 'Failed', hi: 'फेल्ड', descEn: 'Order could not be completed.', descHi: 'ऑर्डर पूरा नहीं हो सका।' },
];

const paymentStatuses = [
  { en: 'Payment Due', hi: 'पेमेंट पेंडिंग', descEn: 'Priced and ready — payment has not been made yet.', descHi: 'कीमत तय है — पेमेंट अभी पेंडिंग है।' },
  { en: 'Paid', hi: 'पेमेंट हो गया', descEn: 'Fully paid.', descHi: 'पूरा पेमेंट हो चुका है।' },
  { en: 'Advance Paid', hi: 'अग्रिम पेमेंट हो गया', descEn: 'Scheduled order only: the 20% advance is paid; the remaining 80% is still due before the dispatch date, or the order stays held and won\'t dispatch.', descHi: 'सिर्फ शेड्यूल किए गए ऑर्डर के लिए: 20% अग्रिम पेमेंट हो गया; शेष 80% डिस्पैच तारीख से पहले देना है, वरना ऑर्डर रुका रहेगा और डिस्पैच नहीं होगा।' },
  { en: 'Pending Quotation', hi: 'कोटेशन पेंडिंग', descEn: "Contains a custom item that isn't priced yet — payment opens once you accept a quotation.", descHi: 'इसमें एक कस्टम आइटम है जिसकी कीमत तय नहीं — कोटेशन एक्सेप्ट करने पर पेमेंट शुरू होगा।' },
  { en: 'Refunded', hi: 'रिफंड हो गया', descEn: 'A cancelled order\'s advance was refunded by an admin, case-by-case.', descHi: 'रद्द किए गए ऑर्डर का अग्रिम पेमेंट एडमिन द्वारा केस-दर-केस रिफंड किया गया।' },
];

const quotationStatuses = [
  { en: 'Provided', hi: 'दी गई', descEn: 'Our team has sent a price for your custom requirement.', descHi: 'हमारी टीम ने आपकी कस्टम ज़रूरत के लिए कीमत भेज दी है।' },
  { en: 'Accepted', hi: 'एक्सेप्टेड', descEn: 'You accepted it — the order moves to Payment Due.', descHi: 'आपने एक्सेप्ट कर लिया — ऑर्डर अब पेमेंट पेंडिंग में है।' },
  { en: 'Rejected', hi: 'रिजेक्टेड', descEn: "You declined it — our team can send a revised quotation.", descHi: 'आपने रिजेक्ट किया — हमारी टीम नया कोटेशन भेज सकती है।' },
  { en: 'Expired', hi: 'एक्सपायर्ड', descEn: 'The quotation was not responded to in time.', descHi: 'कोटेशन का समय पर जवाब नहीं दिया गया।' },
  { en: 'Superseded', hi: 'बदल दी गई', descEn: 'Replaced by a newer quotation for the same requirement.', descHi: 'उसी ज़रूरत के लिए नई कोटेशन से बदल दी गई।' },
];

// Matches the Edit Profile form in src/pages/AccountSettings.jsx field-for-field.
const profileFields = [
  { en: 'Full Name', hi: 'पूरा नाम', descEn: 'Up to 100 letters.', descHi: '100 अक्षर तक।' },
  { en: 'Email', hi: 'ईमेल', descEn: 'Required — used for order updates.', descHi: 'ज़रूरी — ऑर्डर अपडेट के लिए इस्तेमाल होता है।' },
  { en: 'Full Address', hi: 'पूरा पता', descEn: 'Your house number, street, and any landmark.', descHi: 'मकान नंबर, गली और कोई लैंडमार्क।' },
  { en: 'PIN Code', hi: 'पिन कोड', descEn: "Just type your 6-digit PIN — your country, state, and district fill in by themselves. If your city isn't picked automatically, choose it from the list.", descHi: '6 अंकों का पिन कोड डालें — देश, राज्य और ज़िला अपने आप भर जाएंगे। शहर अपने आप न चुना जाए तो सूची से चुन लें।' },
  { en: 'Village / Locality', hi: 'गांव / इलाका', descEn: 'Add this too, so your delivery reaches the right place.', descHi: 'डिलीवरी सही जगह पहुंचे, इसलिए यह भी भरें।' },
];

function Section({ icon: Icon, titleEn, titleHi, lang, children }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 mb-5">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] flex items-center justify-center text-[#0B5ED7] shrink-0">
          <Icon size={18} strokeWidth={2.25} />
        </div>
        <h2 className="text-base md:text-lg font-bold text-slate-900 m-0">
          {lang === 'en' ? titleEn : titleHi}
        </h2>
      </div>
      {children}
    </div>
  );
}

function StatusTable({ rows, lang }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={i !== rows.length - 1 ? 'border-b border-slate-100' : ''}>
              <td className="py-2.5 pr-4 font-bold text-slate-800 whitespace-nowrap align-top">
                {lang === 'en' ? r.en : r.hi}
              </td>
              <td className="py-2.5 text-slate-500 align-top">
                {lang === 'en' ? r.descEn : r.descHi}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function UserGuide() {
  const { lang } = useLang();
  const navigate = useNavigate();

  return (
    <div className="animate-in pb-16 max-w-3xl mx-auto">
      <button
        onClick={() => navigate('/')}
        className="flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-[#0B5ED7] mb-4 cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" /> {lang === 'en' ? 'Back to Home' : 'होम पर वापस जाएं'}
      </button>

      <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mb-2">
        {lang === 'en' ? 'User Guide' : 'यूज़र गाइड'}
      </h1>
      <p className="text-slate-500 mb-8">
        {lang === 'en'
          ? 'Everything you need to know about ordering, your profile & address, custom requirements, and tracking on SNE Platform.'
          : 'SNE Platform पर ऑर्डर करने, प्रोफ़ाइल व पता, कस्टम ज़रूरतों और ट्रैकिंग के बारे में सब कुछ।'}
      </p>

      <Section icon={PackageCheck} titleEn="Placing an Order" titleHi="ऑर्डर करना" lang={lang}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
          {steps.map((s, i) => {
            const Icon = s.icon;
            return (
              <div key={i} className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center text-[#0B5ED7] shrink-0">
                  <Icon size={15} strokeWidth={2.25} />
                </div>
                <div>
                  <div className="font-bold text-sm text-slate-900">{i + 1}. {lang === 'en' ? s.titleEn : s.titleHi}</div>
                  <div className="text-xs text-slate-500">{lang === 'en' ? s.bodyEn : s.bodyHi}</div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-sm font-bold text-slate-800 mb-2">
            {lang === 'en' ? 'Payment Options' : 'पेमेंट ऑप्शन'}
          </h3>
          <div className="space-y-2">
            {paymentMethods.map((p, i) => (
              <div key={i} className="text-sm">
                <span className="font-bold text-slate-800">{lang === 'en' ? p.en : p.hi}</span>
                <span className="text-slate-500"> — {lang === 'en' ? p.descEn : p.descHi}</span>
              </div>
            ))}
          </div>
        </div>
      </Section>

      <Section icon={MapPin} titleEn="Your Profile & Address" titleHi="आपकी प्रोफ़ाइल और पता" lang={lang}>
        <p className="text-sm text-slate-500 mb-4">
          {lang === 'en'
            ? 'Tap the account icon at the top and open "Edit Profile" — this is also where your delivery address lives.'
            : 'ऊपर मौजूद अकाउंट आइकन पर टैप करें और "प्रोफाइल संपादित करें" खोलें — यहीं आपका डिलीवरी पता भी है।'}
        </p>
        <div className="space-y-2 mb-4">
          {profileFields.map((f, i) => (
            <div key={i} className="text-sm">
              <span className="font-bold text-slate-800">{lang === 'en' ? f.en : f.hi}</span>
              <span className="text-slate-500"> — {lang === 'en' ? f.descEn : f.descHi}</span>
            </div>
          ))}
        </div>
        <button onClick={() => navigate('/account')} className="text-sm font-bold text-[#0B5ED7] hover:underline">
          {lang === 'en' ? 'Go to Account Settings →' : 'अकाउंट सेटिंग्स पर जाएं →'}
        </button>
      </Section>

      <Section icon={MessageSquareText} titleEn="Submit Your Suggestion & Quotations" titleHi="अपना सुझाव भेजें और कोटेशन" lang={lang}>
        <p className="text-sm text-slate-500 mb-3">
          {lang === 'en'
            ? "Can't find something in the catalogue? Use \"Submit Your Suggestion\" to describe what you need and enter an estimated quantity."
            : 'कैटलॉग में कुछ नहीं मिला? "अपना सुझाव भेजें" का उपयोग करें — डिटेल्स लिखें और एस्टिमेटेड क्वांटिटी डालें।'}
        </p>
        <p className="text-sm text-slate-500 mb-4">
          {lang === 'en'
            ? "If the requirement isn't priced yet, the order is held as \"Pending Quotation\". Our team reviews it and sends a quotation. You can then accept it — the order moves to \"Payment Due\" so you can pay — or reject it, and our team can send a revised one."
            : 'अगर कीमत तय नहीं है, तो ऑर्डर "कोटेशन पेंडिंग" में रहता है। हमारी टीम इसकी रिव्यू करके कोटेशन भेजती है। आप इसे एक्सेप्ट कर सकते हैं — ऑर्डर "पेमेंट पेंडिंग" में चला जाता है — या रिजेक्ट कर सकते हैं, और टीम नया कोटेशन भेज सकती है।'}
        </p>
        <button
          onClick={() => navigate('/add-requirement')}
          className="text-sm font-bold text-[#0B5ED7] hover:underline"
        >
          {lang === 'en' ? 'Go to Submit Your Suggestion →' : 'अपना सुझाव भेजें पर जाएं →'}
        </button>
      </Section>

      <Section icon={FileText} titleEn="Order & Payment Status Guide" titleHi="ऑर्डर और पेमेंट स्टेटस गाइड" lang={lang}>
        <h3 className="text-sm font-bold text-slate-800 mb-2">{lang === 'en' ? 'Order Status' : 'ऑर्डर स्टेटस'}</h3>
        <StatusTable rows={orderStatuses} lang={lang} />
        <h3 className="text-sm font-bold text-slate-800 mb-2 mt-5">{lang === 'en' ? 'Payment Status' : 'पेमेंट स्टेटस'}</h3>
        <StatusTable rows={paymentStatuses} lang={lang} />
        <h3 className="text-sm font-bold text-slate-800 mb-2 mt-5">{lang === 'en' ? 'Quotation Status' : 'कोटेशन स्टेटस'}</h3>
        <StatusTable rows={quotationStatuses} lang={lang} />
      </Section>

      <Section icon={Truck} titleEn="Tracking & Invoices" titleHi="ट्रैकिंग और इनवॉइस" lang={lang}>
        <p className="text-sm text-slate-500">
          {lang === 'en'
            ? 'Open "My Orders" to see every order you\'ve placed. Tap an order to see its tracking timeline and current status. Every order — paid or not — has a "View Invoice" button to see its bill.'
            : '"मेरे ऑर्डर" में अपने सभी ऑर्डर देखें। किसी ऑर्डर पर टैप करें तो ट्रैकिंग टाइमलाइन और मौजूदा स्थिति दिखेगी। हर ऑर्डर में — पेमेंट हुआ हो या न हुआ हो — "इनवॉइस देखें" बटन से इनवॉइस देखा जा सकता है।'}
        </p>
      </Section>

      <Section icon={HelpCircle} titleEn="Need Help?" titleHi="मदद चाहिए?" lang={lang}>
        <p className="text-sm text-slate-500 mb-4">
          {lang === 'en'
            ? 'The Help page has FAQs and delivery/returns info. Or reach us directly:'
            : 'Help पेज पर FAQ और डिलीवरी/वापसी जानकारी है। या सीधे संपर्क करें:'}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <a href="tel:+918875137569" className="flex items-center gap-3 border border-slate-200 rounded-xl p-3 hover:border-[#0B5ED7] transition-colors">
            <PhoneCall className="h-5 w-5 text-slate-500 shrink-0" />
            <span className="text-sm font-semibold text-slate-800">+91 88751 37569</span>
          </a>
          <a href="https://wa.me/918875137569" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 border border-slate-200 rounded-xl p-3 hover:border-[#16A34A] transition-colors">
            <MessageCircle className="h-5 w-5 text-[#16A34A] shrink-0" />
            <span className="text-sm font-semibold text-slate-800">{lang === 'en' ? 'WhatsApp' : 'व्हाट्सएप'}</span>
          </a>
        </div>
        <button onClick={() => navigate('/help')} className="text-sm font-bold text-[#0B5ED7] hover:underline">
          {lang === 'en' ? 'Go to Help →' : 'Help पर जाएं →'}
        </button>
      </Section>
    </div>
  );
}
