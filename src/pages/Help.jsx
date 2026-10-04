import { PhoneCall, MessageCircle, Clock, HelpCircle, FileText, Truck } from 'lucide-react';
import { useLang } from '../lib/i18n';

const faqList = [
  { q: 'How long does delivery take?', a: 'Standard delivery takes 3–7 business days depending on your location. For remote areas it may take up to 10 days.' },
  { q: 'Can I order products not in the catalogue?', a: 'Yes! Use "Submit Your Suggestion" to tell us what you need and we will source it for you.' },
  { q: 'What payment options are available?', a: 'We offer Pay Now (UPI/bank transfer), Advance Payment (20%), and Pay Later (on delivery).' },
  { q: 'How do I track my order?', a: 'Go to "My Orders" from the menu. Each order shows a real-time tracking timeline.' },
  { q: 'What is SNE GET?', a: 'SNE GET is your unique sourcing ID assigned by our field agent to link your order to a specific outlet or business.' }
];

export default function Help() {
  const { t } = useLang();

  return (
    <div className="animate-fade-in" style={{ maxWidth: '700px', margin: '0 auto', paddingBottom: '64px' }}>
      <h1 style={{ marginBottom: '8px' }}>{t('Help')}</h1>
      <p style={{ marginBottom: '32px' }}>
        {t('We\'re here to help. Contact us or find answers below.')}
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
            <h3 style={{ fontSize: '0.95rem', lineHeight: '1.2', minHeight: '2.3rem', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '4px' }}>{t('Call Us')}</h3>
            <p style={{ fontSize: '0.8rem' }}>+91 88751 37569</p>
            <p style={{ fontSize: '0.75rem', lineHeight: '1.3', minHeight: '2rem', marginTop: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {t('Mon–Sat, 9am–6pm')}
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
            <h3 style={{ fontSize: '0.95rem', lineHeight: '1.2', minHeight: '2.3rem', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '4px' }}>{t('WhatsApp Us')}</h3>
            <p style={{ fontSize: '0.8rem' }}>+91 88751 37569</p>
            <p style={{ fontSize: '0.75rem', lineHeight: '1.3', minHeight: '2rem', marginTop: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {t('Usually replies in 1 hr')}
            </p>
          </div>
        </a>
      </div>

      {/* Info Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '40px' }}>
        <div style={{ display: 'flex', gap: '16px', backgroundColor: 'var(--surface-color)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '16px' }}>
          <Truck size={24} color="var(--text-muted)" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <h3 style={{ fontSize: '0.95rem', marginBottom: '4px' }}>{t('Delivery Coverage')}</h3>
            <p style={{ fontSize: '0.875rem' }}>
              {t('We deliver across rural and semi-urban India. Remote areas may take additional 2–3 days.')}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '16px', backgroundColor: 'var(--surface-color)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '16px' }}>
          <Clock size={24} color="var(--text-muted)" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <h3 style={{ fontSize: '0.95rem', marginBottom: '4px' }}>{t('Business Hours')}</h3>
            <p style={{ fontSize: '0.875rem' }}>
              {t('Orders accepted 24/7. Processing happens Mon–Sat, 9 AM – 6 PM IST.')}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '16px', backgroundColor: 'var(--surface-color)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '16px' }}>
          <FileText size={24} color="var(--text-muted)" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div>
            <h3 style={{ fontSize: '0.95rem', marginBottom: '4px' }}>{t('Returns & Cancellations')}</h3>
            <p style={{ fontSize: '0.875rem' }}>
              {t('Contact us within 48 hours of delivery for any quality issues. Cancellations must be made before dispatch.')}
            </p>
          </div>
        </div>
      </div>

      {/* FAQs */}
      <div>
        <h2 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <HelpCircle size={22} />
          {t('Frequently Asked Questions')}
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
