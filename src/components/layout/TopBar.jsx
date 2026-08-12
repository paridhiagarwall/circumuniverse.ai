import { useLang } from '../../contexts/LangContext';
import { useCart } from '../../contexts/CartContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { ShoppingCart, Menu, Globe, ChevronLeft, User } from 'lucide-react';
import { useState } from 'react';

export default function TopBar() {
  const { lang, toggleLang, t } = useLang();
  const { cartCount } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isHome = location.pathname === '/';

  const navLinks = [
    { path: '/', label: t('home') },
    { path: '/catalogue', label: t('catalogue') },
    { path: '/analytics', label: lang === 'en' ? 'Dashboard' : 'डैशबोर्ड' },
    { path: '/orders', label: t('orders') },
    { path: '/help', label: t('help') }
  ];

  return (
    <>
      <header style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: '70px',
        backgroundColor: 'var(--surface-color)',
        borderBottom: '1px solid var(--border-color)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 50,
      }}>
        <div style={{ 
          width: '100%', 
          maxWidth: 'var(--max-width)', 
          padding: '0 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          
          {/* Mobile Back / Menu & Logo */}
          <div className="flex items-center gap-4">
            <div className="desktop-hidden" style={{ display: 'none' }}>
              {/* Using a simple inline style for responsive display */}
              <style>{`
                @media(max-width: 768px) {
                  .desktop-hidden { display: block !important; }
                  .mobile-hidden { display: none !important; }
                }
              `}</style>
              {!isHome ? (
                <button onClick={() => navigate(-1)} style={{ padding: '8px', color: 'var(--text-main)' }}>
                  <ChevronLeft size={24} />
                </button>
              ) : (
                <button onClick={() => setMobileMenuOpen(true)} style={{ padding: '8px', color: 'var(--text-main)' }}>
                  <Menu size={24} />
                </button>
              )}
            </div>
            <div 
              onClick={() => navigate('/')} 
              style={{ fontSize: '1.75rem', fontWeight: '800', cursor: 'pointer', letterSpacing: '-1px' }}
            >
              SNE
            </div>
          </div>

          {/* Desktop Nav */}
          <nav className="mobile-hidden" style={{ display: 'flex', gap: '24px' }}>
            {navLinks.map(link => (
              <button 
                key={link.path}
                onClick={() => navigate(link.path)}
                style={{
                  fontWeight: '600',
                  color: location.pathname === link.path ? 'var(--primary-color)' : 'var(--text-muted)',
                  borderBottom: location.pathname === link.path ? '2px solid var(--primary-color)' : '2px solid transparent',
                  paddingBottom: '4px'
                }}
              >
                {link.label}
              </button>
            ))}
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-4">
            <button 
              onClick={toggleLang}
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '4px',
                border: '1px solid var(--border-color)',
                padding: '4px 10px',
                borderRadius: 'var(--radius-full)',
                fontWeight: '600',
                fontSize: '0.875rem'
              }}
            >
              <Globe size={16} />
              {lang === 'en' ? 'हिन्दी' : 'EN'}
            </button>

            <button className="mobile-hidden" onClick={() => navigate('/account')} style={{ padding: '8px' }} title={lang === 'en' ? 'Account Settings' : 'खाता सेटिंग'}>
              <User size={24} color="var(--text-main)" />
            </button>

            <div style={{ position: 'relative', cursor: 'pointer', padding: '8px' }} onClick={() => navigate('/cart')}>
              <ShoppingCart size={24} color="var(--text-main)" />
              {cartCount > 0 && (
                <div style={{
                  position: 'absolute',
                  top: '0px',
                  right: '0px',
                  backgroundColor: 'var(--danger-color)',
                  color: 'white',
                  fontSize: '0.7rem',
                  fontWeight: 'bold',
                  borderRadius: '50%',
                  width: '18px',
                  height: '18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {cartCount}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Drawer (Simplistic implementation) */}
      {mobileMenuOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 100
        }} onClick={() => setMobileMenuOpen(false)}>
          <div style={{
            position: 'absolute', top: 0, left: 0, bottom: 0, width: '250px',
            backgroundColor: 'var(--surface-color)', padding: '24px',
            display: 'flex', flexDirection: 'column', gap: '24px'
          }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: '1.75rem', fontWeight: '800', letterSpacing: '-1px' }}>SNE</div>
            <nav style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {navLinks.map(link => (
                <button 
                  key={link.path}
                  onClick={() => { navigate(link.path); setMobileMenuOpen(false); }}
                  style={{ textAlign: 'left', fontSize: '1.125rem', fontWeight: '600', color: location.pathname === link.path ? 'var(--primary-color)' : 'var(--text-main)' }}
                >
                  {link.label}
                </button>
              ))}
              <button onClick={() => { navigate('/account'); setMobileMenuOpen(false); }} style={{ textAlign: 'left', fontSize: '1.125rem', fontWeight: '600', color: 'var(--text-main)', marginTop: '16px', borderTop: '1px solid var(--border-color)', paddingTop: '16px' }}>
                {lang === 'en' ? '👤 Account Settings' : '👤 खाता सेटिंग'}
              </button>
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
