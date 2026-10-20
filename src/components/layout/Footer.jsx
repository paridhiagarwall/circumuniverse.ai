import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { apiFetch } from '../../lib/api';
import { Mail, Phone, MapPin } from 'lucide-react';
import { useLang } from '../../lib/i18n';

export default function Footer() {
  const { user } = useAuth();
  const { t } = useLang();
  // Legal links only appear once the owner has published that document
  // (Business Settings); they used to be dead "#" placeholders.
  const [legal, setLegal] = useState({ terms: false, privacy: false });
  useEffect(() => {
    apiFetch('/settings/public')
      .then((d) => setLegal({ terms: !!d?.legal?.terms, privacy: !!d?.legal?.privacy }))
      .catch(() => {});
  }, []);
  const legalLinks = [
    legal.privacy && { to: '/privacy', label: 'Privacy' },
    legal.terms && { to: '/terms', label: 'Terms' },
  ].filter(Boolean);

  return (
    <footer style={{
      backgroundColor: 'var(--primary-color)',
      color: 'white',
      padding: '48px 24px 24px',
      marginTop: 'auto'
    }}>
      <div style={{
        maxWidth: 'var(--max-width)', margin: '0 auto',
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '40px'
      }}>

        {/* Brand */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
            {/* Matches the translucent-white-on-blue treatment used in Auth.jsx's
                branding panel — both sit on the same blue, unlike the solid-blue
                mark used on white backgrounds (TopBar). Was previously an
                unrelated orange gradient, inconsistent with every other instance
                of this logo in the app. */}
            <div style={{ width: '36px', height: '36px', background: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '900', fontSize: '0.85rem', color: 'white' }}>CU</div>
            <span style={{ fontWeight: '800', fontSize: '1.1rem', letterSpacing: '-0.5px' }}>CircumUniverse</span>
          </div>
          <p style={{ color: 'rgba(255,255,255,0.55)', fontSize: '0.875rem', lineHeight: '1.7', maxWidth: '260px', marginBottom: '20px' }}>
            {t('The bulk-ordering platform for sellers of any product or service — anywhere.')}
          </p>
          <div style={{ display: 'flex', gap: '10px' }}>
            {['Facebook', 'Twitter', 'Instagram'].map(s => (
              <a key={s} href="#" style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.8rem', fontWeight: '600', padding: '5px 10px', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '6px', transition: 'all 0.2s' }}
                onMouseOver={e => { e.currentTarget.style.color = 'white'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.35)'; }}
                onMouseOut={e => { e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)'; }}>
                {s}
              </a>
            ))}
          </div>
        </div>

        {/* Quick Links — every one of these routes is behind ProtectedRoute, so
            there's nothing to link to while logged out (it would just bounce
            back to /auth on click). */}
        {user && (
          <div>
            <h4 style={{ fontSize: '0.75rem', fontWeight: '700', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.4)', marginBottom: '16px' }}>
              {t('Quick Links')}
            </h4>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {[
                { href: '/', label: 'Home' },
                { href: '/analytics', label: 'Dashboard' },
                { href: '/catalogue', label: 'Catalogue' },
                { href: '/cart', label: 'Cart' },
                { href: '/orders', label: 'My Orders' }
              ].map(link => (
                <li key={link.href}>
                  <a href={link.href} style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.9rem', transition: 'color 0.15s' }}
                    onMouseOver={e => e.currentTarget.style.color = 'white'}
                    onMouseOut={e => e.currentTarget.style.color = 'rgba(255,255,255,0.6)'}>
                    {t(link.label)}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Contact */}
        <div>
          <h4 style={{ fontSize: '0.75rem', fontWeight: '700', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.4)', marginBottom: '16px' }}>
            {t('Contact Us')}
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {[
              { Icon: Phone, text: '+91 88751 37569' },
              { Icon: Mail, text: 'support@circumuniverse.in' },
              { Icon: MapPin, text: 'Sector 62, Noida, UP 201309' },
            ].map(({ Icon, text }, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <Icon size={16} color="var(--accent-color)" style={{ flexShrink: 0, marginTop: '3px' }} />
                <span style={{ color: 'rgba(255,255,255,0.65)', fontSize: '0.875rem', lineHeight: '1.5' }}>{text}</span>
              </div>
            ))}
          </div>
        </div>

        {/* App Info */}
        <div>
          <h4 style={{ fontSize: '0.75rem', fontWeight: '700', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.4)', marginBottom: '16px' }}>
            {t('Why CircumUniverse?')}
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {[
              { icon: '✓', text: 'Direct from sellers, no middlemen' },
              { icon: '✓', text: 'Order from anywhere, delivered anywhere' },
              { icon: '✓', text: 'Order Now or for Later' },
            ].map((item, i) => (
              <div key={i} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                <span style={{ color: 'var(--accent-color)', fontWeight: '700', flexShrink: 0 }}>{item.icon}</span>
                <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.875rem' }}>{t(item.text)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 'var(--max-width)', margin: '40px auto 0', paddingTop: '20px', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <p style={{ color: 'rgba(255,255,255,0.35)', fontSize: '0.8rem', margin: 0 }}>
          © {new Date().getFullYear()} CircumUniverse. {t('All rights reserved.')}
        </p>
        <div style={{ display: 'flex', gap: '16px' }}>
          {legalLinks.map(l => (
            <Link key={l.to} to={l.to} style={{ color: 'rgba(255,255,255,0.35)', fontSize: '0.8rem', transition: 'color 0.15s' }}
              onMouseOver={e => e.currentTarget.style.color = 'rgba(255,255,255,0.7)'}
              onMouseOut={e => e.currentTarget.style.color = 'rgba(255,255,255,0.35)'}>
              {t(l.label)}
            </Link>
          ))}
        </div>
      </div>
    </footer>
  );
}
