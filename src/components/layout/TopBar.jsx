import { useState, useRef, useEffect } from 'react';
import { useLang } from '../../contexts/LangContext';
import { useAuth } from '../../contexts/AuthContext';
import { useCart } from '../../contexts/CartContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { User, BarChart2, Package, HelpCircle, Home, ArrowLeft, LogIn, LogOut, ShoppingCart } from 'lucide-react';
import { Button } from '../ui/Button';
import ConfirmDialog from '../ui/ConfirmDialog';

export default function TopBar() {
  const { lang, t } = useLang();
  const { cartCount } = useCart();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Mobile profile menu opens on tap, not hover — there's no hover state on
  // a touchscreen. Closes on outside tap/touch, or after picking an item.
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const mobileMenuRef = useRef(null);
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleClickOutside = (e) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [mobileMenuOpen]);

  // Cart badge clears once the user actually visits /cart — not tied to
  // cartCount directly, so it doesn't reappear until *new* items are added
  // after that visit. Persisted so it survives a refresh/relogin.
  const [seenCartCount, setSeenCartCount] = useState(() => {
    const stored = Number(localStorage.getItem('sne_cart_seen_count'));
    return Number.isFinite(stored) ? stored : 0;
  });
  useEffect(() => {
    if (location.pathname === '/cart') {
      setSeenCartCount(cartCount);
      localStorage.setItem('sne_cart_seen_count', String(cartCount));
    }
  }, [location.pathname, cartCount]);
  const unseenCartCount = Math.max(0, cartCount - seenCartCount);

  // Orders and Help now live in the profile dropdown (top-right) — kept here
  // only as the destinations still specific to top-level browsing.
  const navLinks = [
    { path: '/', label: t('home'), icon: Home },
    { path: '/analytics', label: lang === 'en' ? 'Dashboard' : 'डैशबोर्ड', icon: BarChart2 },
    { path: '/catalogue', label: t('catalogue'), icon: Package },
  ];

  const isActive = (path) => location.pathname === path;

  return (
    <header className="fixed top-0 left-0 right-0 h-[64px] bg-white border-b border-border z-50 flex items-center shadow-sm">
      <div className="w-full max-w-[var(--max-width)] mx-auto px-4 flex items-center justify-between gap-4">

        {/* Logo */}
        <div className="flex items-center gap-3">
          {location.pathname !== '/' && (
            <Button
              variant="ghost" size="icon"
              onClick={() => navigate(-1)}
              className="md:hidden text-foreground -ml-2"
              title={lang === 'en' ? 'Go Back' : 'वापस जाएँ'}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
          )}
          
          <div onClick={() => navigate('/')} className="flex items-center gap-2 cursor-pointer">
            <div className="w-8 h-8 bg-primary rounded-md flex items-center justify-center font-black text-sm text-primary-foreground tracking-tighter shadow-sm">
              SNE
            </div>
            <span className="text-foreground font-extrabold text-base sm:text-lg tracking-tight leading-tight whitespace-nowrap">
              Platform
            </span>
          </div>
        </div>

        {/* Desktop Nav — every one of these routes is behind ProtectedRoute, so
            there is nothing useful to show here while logged out (it would just
            bounce back to /auth on click). */}
        {user && (
          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map(link => (
              <button
                key={link.path}
                onClick={() => navigate(link.path)}
                className={`px-4 py-2 font-bold rounded-xl transition-all duration-200 ease-in-out ${
                  isActive(link.path)
                    ? 'bg-[#0B5ED7] text-white shadow-sm hover:bg-[#0B5ED7] hover:text-white'
                    : 'text-slate-600 bg-transparent hover:bg-[#0B5ED7] hover:text-white'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>
        )}

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {/* Account or Auth */}
          {user ? (
            <div className="flex items-center gap-1 md:gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => navigate('/cart')}
                className="h-9 w-9 rounded-full hidden md:flex relative"
                title={lang === 'en' ? 'Cart' : 'कार्ट'}
                aria-label={lang === 'en' ? 'Cart' : 'कार्ट'}
              >
                <ShoppingCart className="h-4 w-4" />
                {unseenCartCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white shadow-sm">
                    {unseenCartCount}
                  </span>
                )}
              </Button>
              <div className="relative hidden md:block group">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 rounded-full relative"
                  title={lang === 'en' ? 'Profile' : 'प्रोफ़ाइल'}
                  aria-label={lang === 'en' ? 'Profile menu' : 'प्रोफ़ाइल मेनू'}
                >
                  <User className="h-4 w-4" />
                </Button>
                {/* pt-2 bridges the gap between button and panel so hover doesn't drop when the cursor crosses it */}
                <div className="absolute right-0 top-full pt-2 hidden group-hover:block z-50">
                  <div className="w-48 max-h-24 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg py-1.5">
                    {[
                      { path: '/account', label: lang === 'en' ? 'Account' : 'खाता', icon: User },
                      { path: '/orders', label: lang === 'en' ? 'Orders' : 'ऑर्डर', icon: Package },
                      { path: '/add-requirement', label: lang === 'en' ? 'Requirements' : 'ज़रूरतें', icon: ShoppingCart },
                      { path: '/help', label: t('help'), icon: HelpCircle },
                    ].map(item => {
                      const ItemIcon = item.icon;
                      return (
                        <button
                          key={item.path}
                          onClick={() => navigate(item.path)}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#0B5ED7] transition-colors text-left"
                        >
                          <ItemIcon className="h-4 w-4 shrink-0" />
                          <span className="flex-1">{item.label}</span>
                          {item.badge > 0 && (
                            <span className="text-[10px] font-bold bg-[#EFF6FF] text-[#0B5ED7] rounded-full px-1.5 py-0.5">{item.badge}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              <Button
                variant="outline"
                size="icon"
                onClick={() => navigate('/cart')}
                className="h-9 w-9 rounded-full md:hidden relative"
                title={lang === 'en' ? 'Cart' : 'कार्ट'}
                aria-label={lang === 'en' ? 'Cart' : 'कार्ट'}
              >
                <ShoppingCart className="h-4 w-4" />
                {unseenCartCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white shadow-sm">
                    {unseenCartCount}
                  </span>
                )}
              </Button>
              <div className="relative md:hidden" ref={mobileMenuRef}>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setMobileMenuOpen(o => !o)}
                  className="h-9 w-9 rounded-full relative"
                  title={lang === 'en' ? 'Profile' : 'प्रोफ़ाइल'}
                  aria-label={lang === 'en' ? 'Profile menu' : 'प्रोफ़ाइल मेनू'}
                  aria-expanded={mobileMenuOpen}
                >
                  <User className="h-4 w-4" />
                </Button>
                {mobileMenuOpen && (
                  <div className="absolute right-0 top-full mt-2 z-50 w-48 max-h-24 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg py-1.5">
                    {[
                      { path: '/account', label: lang === 'en' ? 'Account' : 'खाता', icon: User },
                      { path: '/orders', label: lang === 'en' ? 'Orders' : 'ऑर्डर', icon: Package },
                      { path: '/add-requirement', label: lang === 'en' ? 'Requirements' : 'ज़रूरतें', icon: ShoppingCart },
                      { path: '/help', label: t('help'), icon: HelpCircle },
                    ].map(item => {
                      const ItemIcon = item.icon;
                      return (
                        <button
                          key={item.path}
                          onClick={() => { navigate(item.path); setMobileMenuOpen(false); }}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#0B5ED7] transition-colors text-left"
                        >
                          <ItemIcon className="h-4 w-4 shrink-0" />
                          <span className="flex-1">{item.label}</span>
                          {item.badge > 0 && (
                            <span className="text-[10px] font-bold bg-[#EFF6FF] text-[#0B5ED7] rounded-full px-1.5 py-0.5">{item.badge}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setLogoutConfirmOpen(true)}
                className="h-9 w-9 rounded-full text-red-500 hover:text-red-700 hover:bg-red-50"
                title={lang === 'en' ? 'Logout' : 'लॉग आउट'}
              >
                <LogOut className="h-4 w-4" />
              </Button>
              <ConfirmDialog
                open={logoutConfirmOpen}
                message={lang === 'en' ? 'Are you sure you want to log out?' : 'क्या आप वाकई लॉग आउट करना चाहते हैं?'}
                confirmLabel={lang === 'en' ? 'Log Out' : 'लॉग आउट'}
                cancelLabel={lang === 'en' ? 'Cancel' : 'रद्द करें'}
                onCancel={() => setLogoutConfirmOpen(false)}
                onConfirm={() => {
                  setLogoutConfirmOpen(false);
                  logout();
                  navigate('/auth');
                }}
              />
            </div>
          ) : location.pathname !== '/auth' && (
            // Redundant on the auth page itself — you're already there.
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/auth')}
              className="h-9 hidden md:flex font-bold"
            >
              <LogIn className="h-4 w-4 mr-1" />
              Sign In
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
