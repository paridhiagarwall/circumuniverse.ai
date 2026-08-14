import { useState } from 'react';
import { useLang } from '../../contexts/LangContext';
import { useCart } from '../../contexts/CartContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { ShoppingCart, Menu, Globe, User, X, BarChart2, Package, HelpCircle, Home, ArrowLeft } from 'lucide-react';

export default function TopBar() {
  const { lang, toggleLang, t } = useLang();
  const { cartCount } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { path: '/', label: t('home'), icon: Home },
    { path: '/catalogue', label: t('catalogue'), icon: Package },
    { path: '/analytics', label: lang === 'en' ? 'Dashboard' : 'डैशबोर्ड', icon: BarChart2 },
    { path: '/orders', label: t('orders'), icon: Package },
    { path: '/help', label: t('help'), icon: HelpCircle },
  ];

  const isActive = (path) => location.pathname === path;

  return (
    <>
      <header style={{
        position: 'fixed', top: 0, left: 0, right: 0,
        height: 'var(--topbar-height)',
        backgroundColor: 'rgba(9, 9, 11, 0.85)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        boxShadow: '0 1px 0 rgba(255,255,255,0.06)',
      }}>
        <div style={{
          width: '100%', maxWidth: 'var(--max-width)',
          margin: '0 auto', padding: '0 16px',
          display: 'flex', alignItems: 'center', gap: '16px',
          justifyContent: 'space-between'
        }}>

          {/* Logo + Mobile Menu Toggle */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              onClick={() => setMobileMenuOpen(true)}
              style={{ color: 'white', padding: '6px', display: 'none' }}
              className="mobile-menu-btn"
            >
              <Menu size={22} />
            </button>
            <style>{`
              @media (max-width: 768px) { .mobile-menu-btn { display: flex !important; } .desktop-nav { display: none !important; } }
              @media (min-width: 769px) { .mobile-menu-btn { display: none !important; } }
            `}</style>
            {location.pathname !== '/' && (
              <button
                onClick={() => navigate(-1)}
                style={{ color: 'white', padding: '6px', marginLeft: '-6px', display: 'flex', alignItems: 'center' }}
                title={lang === 'en' ? 'Go Back' : 'वापस जाएँ'}
              >
                <ArrowLeft size={22} />
              </button>
            )}
            <div onClick={() => navigate('/')} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <div style={{
                width: '34px', height: '34px',
                backgroundColor: 'var(--accent-color)',
                borderRadius: '8px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: '900', fontSize: '0.95rem', color: 'white', letterSpacing: '-0.5px'
              }}>
                SNE
              </div>
              <span style={{ color: 'white', fontWeight: '800', fontSize: '1.1rem', letterSpacing: '-0.5px' }}>
                Platform
                <span style={{ display: 'block', fontSize: '0.65rem', fontWeight: '400', color: 'rgba(255,255,255,0.5)', letterSpacing: '0.02em', marginTop: '-2px' }}>
                  B2B Sourcing
                </span>
              </span>
            </div>
          </div>

          {/* Desktop Nav */}
          <nav className="desktop-nav" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {navLinks.map(link => (
              <button
                key={link.path}
                onClick={() => navigate(link.path)}
                style={{
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-sm)',
                  fontWeight: '600',
                  fontSize: '0.875rem',
                  color: isActive(link.path) ? 'white' : 'rgba(255,255,255,0.6)',
                  backgroundColor: isActive(link.path) ? 'rgba(255,255,255,0.12)' : 'transparent',
                  transition: 'all 0.15s',
                }}
                onMouseOver={e => { if (!isActive(link.path)) e.currentTarget.style.color = 'rgba(255,255,255,0.9)'; }}
                onMouseOut={e => { if (!isActive(link.path)) e.currentTarget.style.color = 'rgba(255,255,255,0.6)'; }}
              >
                {link.label}
              </button>
            ))}
          </nav>

          {/* Right Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {/* Lang Toggle */}
            <button
              onClick={toggleLang}
              style={{
                display: 'flex', alignItems: 'center', gap: '5px',
                padding: '5px 12px', borderRadius: 'var(--radius-full)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: 'rgba(255,255,255,0.85)',
                fontWeight: '600', fontSize: '0.8rem',
                transition: 'background 0.15s',
              }}
              onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
              onMouseOut={e => e.currentTarget.style.background = 'transparent'}
            >
              <Globe size={14} />
              {lang === 'en' ? 'हिन्दी' : 'EN'}
            </button>

            {/* Account */}
            <button
              onClick={() => navigate('/account')}
              style={{
                width: '34px', height: '34px', borderRadius: '50%',
                background: 'rgba(255,255,255,0.1)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'white', transition: 'background 0.15s'
              }}
              onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.2)'}
              onMouseOut={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
              title={lang === 'en' ? 'Account' : 'खाता'}
            >
              <User size={16} />
            </button>

            {/* Cart */}
            <button
              onClick={() => navigate('/cart')}
              style={{
                position: 'relative',
                display: 'flex', alignItems: 'center', gap: '6px',
                padding: '7px 14px',
                backgroundColor: 'var(--accent-color)',
                borderRadius: 'var(--radius-sm)',
                color: 'white',
                fontWeight: '700',
                fontSize: '0.875rem',
                transition: 'background 0.15s, transform 0.1s',
              }}
              onMouseOver={e => { e.currentTarget.style.background = 'var(--accent-hover)'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
              onMouseOut={e => { e.currentTarget.style.background = 'var(--accent-color)'; e.currentTarget.style.transform = 'none'; }}
            >
              <ShoppingCart size={16} />
              <span className="desktop-nav">{t('cart')}</span>
              {cartCount > 0 && (
                <span style={{
                  minWidth: '18px', height: '18px', padding: '0 4px',
                  backgroundColor: 'white', color: 'var(--accent-color)',
                  fontSize: '0.65rem', fontWeight: '900',
                  borderRadius: '999px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  lineHeight: 1
                }}>
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 200, backdropFilter: 'blur(2px)' }}
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            style={{
              position: 'absolute', top: 0, left: 0, bottom: 0, width: '280px',
              backgroundColor: 'var(--topbar-bg)',
              display: 'flex', flexDirection: 'column',
              animation: 'slideIn 0.25s ease-out',
            }}
            onClick={e => e.stopPropagation()}
          >
            <style>{`@keyframes slideIn { from { transform: translateX(-100%); } to { transform: translateX(0); } }`}</style>

            {/* Drawer Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '32px', height: '32px', backgroundColor: 'var(--accent-color)', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '900', fontSize: '0.8rem', color: 'white' }}>SNE</div>
                <span style={{ color: 'white', fontWeight: '700', fontSize: '1rem' }}>SNE Platform</span>
              </div>
              <button onClick={() => setMobileMenuOpen(false)} style={{ color: 'rgba(255,255,255,0.5)', padding: '4px' }}>
                <X size={20} />
              </button>
            </div>

            {/* Nav Links */}
            <nav style={{ flex: 1, padding: '12px 8px', overflowY: 'auto' }}>
              {navLinks.map(link => {
                const Icon = link.icon;
                return (
                  <button
                    key={link.path}
                    onClick={() => { navigate(link.path); setMobileMenuOpen(false); }}
                    style={{
                      width: '100%', display: 'flex', alignItems: 'center', gap: '12px',
                      padding: '12px 16px', borderRadius: 'var(--radius-sm)',
                      color: isActive(link.path) ? 'white' : 'rgba(255,255,255,0.6)',
                      backgroundColor: isActive(link.path) ? 'rgba(255,255,255,0.1)' : 'transparent',
                      fontWeight: '600', fontSize: '1rem', textAlign: 'left',
                      marginBottom: '2px', transition: 'all 0.15s',
                    }}
                  >
                    <Icon size={18} />
                    {link.label}
                  </button>
                );
              })}
            </nav>

            {/* Drawer Footer */}
            <div style={{ padding: '16px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
              <button
                onClick={() => { navigate('/account'); setMobileMenuOpen(false); }}
                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', borderRadius: 'var(--radius-sm)', color: 'rgba(255,255,255,0.6)', fontWeight: '600', fontSize: '0.95rem' }}
              >
                <User size={18} />
                {lang === 'en' ? 'Account Settings' : 'खाता सेटिंग'}
              </button>
              <button
                onClick={toggleLang}
                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', borderRadius: 'var(--radius-sm)', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.95rem' }}
              >
                <Globe size={18} />
                {lang === 'en' ? 'Switch to हिन्दी' : 'Switch to English'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
