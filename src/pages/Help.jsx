import { useLang } from '../contexts/LangContext';
import { PhoneCall, MessageCircle, Clock, HelpCircle, FileText, Truck } from 'lucide-react';

const faqs = {
  en: [
    { q: 'How long does delivery take?', a: 'Standard delivery takes 3–7 business days depending on your location. For remote areas it may take up to 10 days.' },
    { q: 'Can I order products not in the catalogue?', a: 'Yes! Use "Submit Your Suggestion" to tell us what you need and we will source it for you.' },
    { q: 'What payment options are available?', a: 'We offer Pay Now (UPI/bank transfer), Advance Payment (20%), and Pay Later (on delivery).' },
    { q: 'How do I track my order?', a: 'Go to "My Orders" from the menu. Each order shows a real-time tracking timeline.' },
    { q: 'What is SNE GET?', a: 'SNE GET is your unique sourcing ID assigned by our field agent to link your order to a specific outlet or business.' }
  ],
  hi: [
    { q: 'डिलीवरी में कितना समय लगता है?', a: 'आपके स्थान के आधार पर सामान्य डिलीवरी 3-7 कार्य दिवसों में होती है। दूरस्थ क्षेत्रों में 10 दिन तक लग सकते हैं।' },
    { q: 'क्या मैं कैटलॉग में न हों ऐसे उत्पाद मंगा सकता हूँ?', a: 'हाँ! "अपनी ज़रूरत बताएं" का उपयोग करें और हम आपके लिए सोर्स करेंगे।' },
    { q: 'कौन से भुगतान विकल्प उपलब्ध हैं?', a: 'हम Pay Now (UPI/बैंक ट्रांसफर), Advance Payment (20%), और Pay Later (डिलीवरी पर) प्रदान करते हैं।' },
    { q: 'मैं अपना ऑर्डर कैसे ट्रैक करूँ?', a: 'मेनू से "मेरे ऑर्डर" पर जाएं। हर ऑर्डर में रियल-टाइम ट्रैकिंग टाइमलाइन दिखती है।' },
    { q: 'SNE GET क्या है?', a: 'SNE GET एक यूनिक सोर्सिंग आईडी है जो हमारे फील्ड एजेंट द्वारा आपके आउटलेट या व्यवसाय से ऑर्डर को जोड़ने के लिए दी जाती है।' }
  ]
};

export default function Help() {
  const { lang, t } = useLang();

  const faqList = lang === 'en' ? faqs.en : faqs.hi;

  return (
    <div className="animate-fade-in" style={{ maxWidth: '700px', margin: '0 auto', paddingBottom: '64px' }}>
      <h1 style={{ marginBottom: '8px' }}>{t('help')}</h1>
      <p style={{ marginBottom: '32px' }}>
        {lang === 'en' ? 'We\'re here to help. Contact us or find answers below.' : 'हम यहाँ आपकी मदद के लिए हैं। संपर्क करें या नीचे जवाब खोजें।'}
      </p>

      {/* Contact Options */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '40px' }}>
        <a href="tel:+918875137569" style={{ textDecoration: 'none' }}>
          <div style={{
            backgroundColor: 'var(--surface-color)',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-md)',
            padding: '20px',
            textAlign: 'center',
            cursor: 'pointer'
          }}>
            <PhoneCall size={28} color="var(--text-main)" style={{ marginBottom: '10px' }} />
            <h3 style={{ fontSize: '0.95rem', lineHeight: '1.2', minHeight: '2.3rem', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '4px' }}>{t('callUs')}</h3>
            <p style={{ fontSize: '0.8rem' }}>+91 88751 37569</p>
            <p style={{ fontSize: '0.75rem', lineHeight: '1.3', minHeight: '2rem', marginTop: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {lang === 'en' ? 'Mon–Sat, 9am–6pm' : 'सोम–शनि, 9am–6pm'}
            </p>
          </div>
        </a>

        <a href="https://wa.me/918875137569" target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
          <div style={{
            backgroundColor: '#f0fdf4',
            border: '1px solid #bbf7d0',
            borderRadius: 'var(--radius-md)',
            padding: '20px',
            textAlign: 'center',
            cursor: 'pointer'
          }}>
            <MessageCircle size={28} color="#16a34a" style={{ marginBottom: '10px' }} />
            <h3 style={{ fontSize: '0.95rem', lineHeight: '1.2', minHeight: '2.3rem', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '4px' }}>{t('whatsappUs')}</h3>
            <p style={{ fontSize: '0.8rem' }}>+91 88751 37569</p>
            <p style={{ fontSize: '0.75rem', lineHeight: '1.3', minHeight: '2rem', marginTop: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {lang === 'en' ? 'Usually replies in 1 hr' : 'आमतौर पर 1 घंटे में जवाब'}
            </p>
          </div>
        </a>
      </div>

      {/* Info Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '40px' }}>
        <div style={{ display: 'flex', gap: '16px', backgroundColor: 'var(--surface-color)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '16px' }}>
          <Truck size={24} color="var(--text-muted)" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <h3 style={{ fontSize: '0.95rem', marginBottom: '4px' }}>{lang === 'en' ? 'Delivery Coverage' : 'डिलीवरी क्षेत्र'}</h3>
            <p style={{ fontSize: '0.875rem' }}>
              {lang === 'en' ? 'We deliver across rural and semi-urban India. Remote areas may take additional 2–3 days.' : 'हम ग्रामीण और अर्ध-शहरी भारत में डिलीवरी करते हैं। दूरस्थ क्षेत्रों में 2-3 दिन अतिरिक्त लग सकते हैं।'}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '16px', backgroundColor: 'var(--surface-color)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '16px' }}>
          <Clock size={24} color="var(--text-muted)" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <h3 style={{ fontSize: '0.95rem', marginBottom: '4px' }}>{lang === 'en' ? 'Business Hours' : 'व्यापार के घंटे'}</h3>
            <p style={{ fontSize: '0.875rem' }}>
              {lang === 'en' ? 'Orders accepted 24/7. Processing happens Mon–Sat, 9 AM – 6 PM IST.' : 'ऑर्डर 24/7 स्वीकार किए जाते हैं। प्रोसेसिंग सोम–शनि, सुबह 9 – शाम 6 बजे IST।'}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '16px', backgroundColor: 'var(--surface-color)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '16px' }}>
          <FileText size={24} color="var(--text-muted)" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <h3 style={{ fontSize: '0.95rem', marginBottom: '4px' }}>{lang === 'en' ? 'Returns & Cancellations' : 'वापसी और रद्दीकरण'}</h3>
            <p style={{ fontSize: '0.875rem' }}>
              {lang === 'en' ? 'Contact us within 48 hours of delivery for any quality issues. Cancellations must be made before dispatch.' : 'किसी भी गुणवत्ता समस्या के लिए डिलीवरी के 48 घंटे के भीतर संपर्क करें। डिस्पैच से पहले रद्दीकरण संभव है।'}
            </p>
          </div>
        </div>
      </div>

      {/* FAQs */}
      <div>
        <h2 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <HelpCircle size={22} />
          {lang === 'en' ? 'Frequently Asked Questions' : 'अक्सर पूछे जाने वाले प्रश्न'}
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {faqList.map((faq, idx) => (
            <details key={idx} style={{ backgroundColor: 'var(--surface-color)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '0', overflow: 'hidden' }}>
              <summary style={{ padding: '16px 20px', fontWeight: '600', cursor: 'pointer', listStyle: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                {faq.q}
                <span style={{ fontSize: '1.25rem', color: 'var(--text-muted)', flexShrink: 0 }}>+</span>
              </summary>
              <div style={{ padding: '0 20px 16px', borderTop: '1px solid var(--border-color)' }}>
                <p style={{ margin: '12px 0 0', lineHeight: '1.7' }}>{faq.a}</p>
              </div>
            </details>
          ))}
        </div>
      </div>
    </div>
  );
}
