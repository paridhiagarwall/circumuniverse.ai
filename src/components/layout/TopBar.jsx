import { useLang } from '../../contexts/LangContext';
import { useCart } from '../../contexts/CartContext';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { ShoppingCart, Globe, User, BarChart2, Package, HelpCircle, Home, ArrowLeft, LogIn, LogOut } from 'lucide-react';
import { Button } from '../ui/Button';

export default function TopBar() {
  const { lang, toggleLang, t } = useLang();
  const { cartCount } = useCart();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const navLinks = [
    { path: '/', label: t('home'), icon: Home },
    { path: '/analytics', label: lang === 'en' ? 'Dashboard' : 'डैशबोर्ड', icon: BarChart2 },
    { path: '/catalogue', label: t('catalogue'), icon: Package },
    { path: '/orders', label: lang === 'en' ? 'My Order' : 'मेरे ऑर्डर', icon: Package },
    { path: '/help', label: t('help'), icon: HelpCircle },
  ];

  const isActive = (path) => location.pathname === path;

  return (
    <header className="fixed top-0 left-0 right-0 h-[64px] bg-white border-b border-border z-50 flex items-center shadow-sm">
      <div className="w-full max-w-7xl mx-auto px-4 flex items-center justify-between gap-4">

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
            <span className="text-foreground font-extrabold text-lg tracking-tight leading-tight hidden sm:block">
              Platform
            </span>
          </div>
        </div>

        {/* Desktop Nav */}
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

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {/* Lang Toggle */}
          <button
            onClick={toggleLang}
            className="flex items-center rounded-xl px-3 h-9 text-xs font-bold border border-slate-200 transition-all duration-200 ease-in-out bg-white text-slate-600 hover:bg-[#0B5ED7] hover:border-[#0B5ED7] hover:text-white"
          >
            <Globe className="h-4 w-4 mr-1 sm:mr-2" />
            <span className="hidden sm:inline">{lang === 'en' ? 'हिन्दी' : 'English'}</span>
            <span className="sm:hidden">{lang === 'en' ? 'HI' : 'EN'}</span>
          </button>

          {/* Account or Auth */}
          {user ? (
            <div className="flex items-center gap-1 md:gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => navigate('/account')}
                className="h-9 w-9 rounded-full hidden md:flex"
                title={lang === 'en' ? 'Account' : 'खाता'}
              >
                <User className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  logout();
                  navigate('/auth');
                }}
                className="h-9 w-9 rounded-full text-red-500 hover:text-red-700 hover:bg-red-50"
                title={lang === 'en' ? 'Logout' : 'लॉग आउट'}
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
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

          {/* Cart */}
          <Button
            onClick={() => navigate('/cart')}
            className="h-9 px-3 relative font-semibold bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <ShoppingCart className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">{t('cart')}</span>
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 bg-white text-primary text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-primary shadow-sm">
                {cartCount}
              </span>
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}
