import { useLang } from '../../contexts/LangContext';
import { Mail, Phone, MapPin, Share2 } from 'lucide-react';

export default function Footer() {
  const { lang, t } = useLang();

  return (
    <footer style={{ 
      backgroundColor: 'var(--primary-color)', 
      color: 'white', 
      padding: '48px 16px 24px',
      marginTop: 'auto'
    }}>
      <div style={{
        maxWidth: 'var(--max-width)',
        margin: '0 auto',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
        gap: '32px'
      }}>
        
        {/* About Company */}
        <div>
          <h2 style={{ fontSize: '1.5rem', marginBottom: '16px', fontWeight: 'bold' }}>SNE</h2>
          <p style={{ color: '#9ca3af', marginBottom: '16px', lineHeight: '1.6' }}>
            {lang === 'en' 
              ? 'SNE is India’s premier B2B sourcing platform, empowering local shopkeepers and small businesses with premium products, reliable delivery, and seamless ordering.' 
              : 'SNE भारत का प्रमुख B2B सोर्सिंग प्लेटफॉर्म है, जो स्थानीय दुकानदारों को बेहतरीन उत्पाद, भरोसेमंद डिलीवरी और आसान ऑर्डरिंग से सशक्त बनाता है।'}
          </p>
          <div style={{ display: 'flex', gap: '16px' }}>
            <a href="#" style={{ color: 'white', opacity: 0.8, textDecoration: 'underline' }}>Facebook</a>
            <a href="#" style={{ color: 'white', opacity: 0.8, textDecoration: 'underline' }}>Twitter</a>
            <a href="#" style={{ color: 'white', opacity: 0.8, textDecoration: 'underline' }}>Instagram</a>
          </div>
        </div>

        {/* Quick Links */}
        <div>
          <h3 style={{ fontSize: '1.125rem', marginBottom: '16px', borderBottom: '1px solid #374151', paddingBottom: '8px' }}>
            {lang === 'en' ? 'Quick Links' : 'त्वरित लिंक'}
          </h3>
          <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '12px', color: '#9ca3af' }}>
            <li><a href="/" style={{ color: 'inherit' }}>{t('home')}</a></li>
            <li><a href="/catalogue" style={{ color: 'inherit' }}>{t('catalogue')}</a></li>
            <li><a href="/cart" style={{ color: 'inherit' }}>{t('cart')}</a></li>
            <li><a href="/orders" style={{ color: 'inherit' }}>{t('orders')}</a></li>
          </ul>
        </div>

        {/* Contact Info */}
        <div>
          <h3 style={{ fontSize: '1.125rem', marginBottom: '16px', borderBottom: '1px solid #374151', paddingBottom: '8px' }}>
            {lang === 'en' ? 'Contact Us' : 'संपर्क करें'}
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', color: '#9ca3af' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Phone size={18} />
              <span>+91 98765 43210</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <Mail size={18} />
              <span>support@sne.in</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
              <MapPin size={18} style={{ flexShrink: 0, marginTop: '4px' }} />
              <span>{lang === 'en' ? 'SNE Headquarters, Sector 62, Noida, UP, 201309' : 'SNE मुख्यालय, सेक्टर 62, नोएडा, यूपी, 201309'}</span>
            </div>
          </div>
        </div>

      </div>

      <div style={{ 
        maxWidth: 'var(--max-width)', 
        margin: '48px auto 0', 
        paddingTop: '24px', 
        borderTop: '1px solid #374151',
        textAlign: 'center',
        color: '#6b7280',
        fontSize: '0.875rem'
      }}>
        &copy; {new Date().getFullYear()} SNE Platform. {lang === 'en' ? 'All rights reserved.' : 'सभी अधिकार सुरक्षित।'}
      </div>
    </footer>
  );
}
