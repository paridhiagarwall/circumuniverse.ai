import { useState } from 'react';
import { useLang } from '../../contexts/LangContext';
import { useCart } from '../../contexts/CartContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { ShoppingCart, Menu, Globe, User, X, BarChart2, Package, HelpCircle, Home, ArrowLeft } from 'lucide-react';
import { Button } from '../ui/Button';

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
      <header className="fixed top-0 left-0 right-0 h-[68px] bg-background border-b border-border z-50 flex items-center">
        <div className="w-full max-w-7xl mx-auto px-4 flex items-center justify-between gap-4">

          {/* Logo + Mobile Menu Toggle */}
          <div className="flex items-center gap-3">
            <Button
              variant="ghost" size="icon"
              className="md:hidden text-foreground"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            
            {location.pathname !== '/' && (
              <Button
                variant="ghost" size="icon"
                onClick={() => navigate(-1)}
                className="text-foreground -ml-2"
                title={lang === 'en' ? 'Go Back' : 'वापस जाएँ'}
              >
                <ArrowLeft className="h-5 w-5" />
              </Button>
            )}
            
            <div onClick={() => navigate('/')} className="flex items-center gap-2 cursor-pointer">
              <div className="w-8 h-8 bg-primary rounded flex items-center justify-center font-black text-sm text-primary-foreground tracking-tighter">
                SNE
              </div>
              <span className="text-foreground font-extrabold text-lg tracking-tight leading-tight">
                Platform
                <span className="block text-[10px] font-medium text-muted-foreground tracking-wide -mt-1">
                  B2B Sourcing
                </span>
              </span>
            </div>
          </div>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map(link => (
              <Button
                key={link.path}
                variant={isActive(link.path) ? "secondary" : "ghost"}
                onClick={() => navigate(link.path)}
                className={`font-semibold ${isActive(link.path) ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {link.label}
              </Button>
            ))}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            {/* Lang Toggle */}
            <Button
              variant="outline"
              size="sm"
              onClick={toggleLang}
              className="hidden sm:flex rounded-full px-3 h-8 text-xs font-semibold"
            >
              <Globe className="h-3 w-3 mr-1" />
              {lang === 'en' ? 'हिन्दी' : 'EN'}
            </Button>

            {/* Account */}
            <Button
              variant="outline"
              size="icon"
              onClick={() => navigate('/account')}
              className="h-8 w-8 rounded-full"
              title={lang === 'en' ? 'Account' : 'खाता'}
            >
              <User className="h-4 w-4" />
            </Button>

            {/* Cart */}
            <Button
              onClick={() => navigate('/cart')}
              className="h-8 px-3 relative font-bold"
            >
              <ShoppingCart className="h-4 w-4 mr-2" />
              <span className="hidden sm:inline">{t('cart')}</span>
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 bg-white text-primary text-[10px] font-black rounded-full flex items-center justify-center border border-primary">
                  {cartCount}
                </span>
              )}
            </Button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-[200] backdrop-blur-sm"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="absolute top-0 left-0 bottom-0 w-[280px] bg-background flex flex-col animate-in slide-in-from-left duration-200"
            onClick={e => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between p-5 border-b border-border">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-primary rounded flex items-center justify-center font-black text-sm text-primary-foreground tracking-tighter">SNE</div>
                <span className="text-foreground font-bold text-base">SNE Platform</span>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setMobileMenuOpen(false)}>
                <X className="h-5 w-5" />
              </Button>
            </div>

            {/* Nav Links */}
            <nav className="flex-1 p-3 overflow-y-auto space-y-1">
              {navLinks.map(link => {
                const Icon = link.icon;
                return (
                  <Button
                    key={link.path}
                    variant={isActive(link.path) ? "secondary" : "ghost"}
                    onClick={() => { navigate(link.path); setMobileMenuOpen(false); }}
                    className="w-full justify-start text-base font-semibold"
                  >
                    <Icon className="h-4 w-4 mr-3" />
                    {link.label}
                  </Button>
                );
              })}
            </nav>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-border space-y-2">
              <Button
                variant="ghost"
                onClick={() => { navigate('/account'); setMobileMenuOpen(false); }}
                className="w-full justify-start font-semibold text-muted-foreground"
              >
                <User className="h-4 w-4 mr-3" />
                {lang === 'en' ? 'Account Settings' : 'खाता सेटिंग'}
              </Button>
              <Button
                variant="ghost"
                onClick={toggleLang}
                className="w-full justify-start font-semibold text-muted-foreground sm:hidden"
              >
                <Globe className="h-4 w-4 mr-3" />
                {lang === 'en' ? 'Switch to हिन्दी' : 'Switch to English'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
