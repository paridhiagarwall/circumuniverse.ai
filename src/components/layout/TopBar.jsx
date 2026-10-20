import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useCart } from '../../contexts/CartContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { User, BarChart2, Package, HelpCircle, Home, ArrowLeft, LogIn, LogOut, ShoppingCart, Shield, Heart } from 'lucide-react';
import { Button } from '../ui/Button';
import ConfirmDialog from '../ui/ConfirmDialog';
import LanguageToggle from '../ui/LanguageToggle';
import { useLang } from '../../lib/i18n';
import { apiFetch } from '../../lib/api';
import { getStore } from '../../lib/storefront';

export default function TopBar() {
  const { cartCount } = useCart();
  const { user, logout, adoptToken } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useLang();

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

  // The header badge (cartCount, from useCart() above) is the real, current
  // cart total — no "seen vs unseen" state to reason about. A previous
  // version only showed items added *since the last /cart visit*, which
  // read as the badge randomly not updating (e.g. bump an already-in-cart
  // item's qty after having visited /cart once, and it stayed hidden even
  // though the cart genuinely has more in it now) — reported twice as
  // "cart count not updating".

  // Orders and Help now live in the profile dropdown (top-right) — kept here
  // only as the destinations still specific to top-level browsing.
  const navLinks = [
    { path: '/', label: 'Home', icon: Home },
    { path: '/analytics', label: 'Dashboard', icon: BarChart2 },
    { path: '/catalogue', label: 'Catalogue', icon: Package },
  ];

  const profileMenuItems = [
    { path: '/account', label: 'Account', icon: User },
    { path: '/orders', label: 'Orders', icon: Package },
    { path: '/wishlist', label: 'Wishlist', icon: Heart },
    { path: '/add-requirement', label: 'Requirements', icon: ShoppingCart },
    { path: '/help', label: 'Help', icon: HelpCircle },
    ...(user?.role === 'admin' ? [{ path: '/admin', label: 'Admin', icon: Shield }] : []),
    ...(user?.platformAdmin ? [{ path: '/platform', label: 'Platform', icon: Shield }] : []),
  ];

  const switchWorkspace = async (tenantId) => {
    if (tenantId === user?.workspace?.id) return;
    try {
      const data = await apiFetch('/workspaces/switch', { method: 'POST', body: JSON.stringify({ tenantId }) });
      await adoptToken(data.token);
      navigate('/');
    } catch {
      // Stay in the current workspace; the select snaps back to it.
    }
  };

  // Browsing a business's storefront (/t/:slug): show its name instead of ours.
  const store = getStore();

  const isActive = (path) => location.pathname === path;

  return (
    <header className="fixed top-0 left-0 right-0 h-[64px] bg-white border-b border-border z-50 flex items-center shadow-xs">
      <div className="w-full max-w-(--max-width) mx-auto px-4 flex items-center justify-between gap-4">

        {/* Logo */}
        <div className="flex items-center gap-3">
          {location.pathname !== '/' && (
            <Button
              variant="ghost" size="icon"
              onClick={() => navigate(-1)}
              className="md:hidden text-foreground -ml-2"
              title={t('Go Back')}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
          )}
          
          <div onClick={() => navigate(store ? `/t/${store.slug}` : '/')} className="flex items-center gap-2 cursor-pointer">
            <div className="w-8 h-8 bg-primary rounded-md flex items-center justify-center font-black text-sm text-primary-foreground tracking-tighter shadow-xs">
              {store ? (store.brand?.logoUrl
                ? <img src={store.brand.logoUrl} alt="" className="w-full h-full object-contain rounded-md" referrerPolicy="no-referrer" />
                : store.name.slice(0, 2).toUpperCase()) : 'CU'}
            </div>
            <span className="text-foreground font-extrabold text-base sm:text-lg tracking-tight leading-tight sm:leading-7 whitespace-nowrap max-w-40 sm:max-w-64 truncate">
              {store ? store.name : 'CircumUniverse'}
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
                    ? 'bg-primary text-white shadow-xs hover:bg-primary hover:text-white'
                    : 'text-slate-600 bg-transparent hover:bg-primary hover:text-white'
                }`}
              >
                {t(link.label)}
              </button>
            ))}
          </nav>
        )}

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {user?.workspaces?.length > 1 && (
            <select
              value={user.workspace?.id || ''}
              onChange={(e) => switchWorkspace(e.target.value)}
              aria-label={t('Workspace')}
              className="hidden sm:block max-w-40 text-sm font-semibold border border-slate-200 rounded-lg px-2 py-1.5 bg-white"
            >
              {user.workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          )}
          <LanguageToggle />
          {/* Account or Auth */}
          {user ? (
            <div className="flex items-center gap-1 md:gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => navigate('/cart')}
                className="h-9 w-9 rounded-full hidden md:flex relative"
                title={t('Cart')}
                aria-label={t('Cart')}
              >
                <ShoppingCart className="h-4 w-4" />
                {cartCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white shadow-xs">
                    {cartCount}
                  </span>
                )}
              </Button>
              <div className="relative hidden md:block group">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 rounded-full relative"
                  title={t('Profile')}
                  aria-label={t('Profile menu')}
                >
                  <User className="h-4 w-4" />
                </Button>
                {/* pt-2 bridges the gap between button and panel so hover doesn't drop when the cursor crosses it */}
                <div className="absolute right-0 top-full pt-2 hidden group-hover:block z-50">
                  <div className="w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5">
                    {profileMenuItems.map(item => {
                      const ItemIcon = item.icon;
                      return (
                        <button
                          key={item.path}
                          onClick={() => navigate(item.path)}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-primary transition-colors text-left"
                        >
                          <ItemIcon className="h-4 w-4 shrink-0" />
                          <span className="flex-1">{t(item.label)}</span>
                          {item.badge > 0 && (
                            <span className="text-[10px] font-bold bg-primary-tint text-primary rounded-full px-1.5 py-0.5">{item.badge}</span>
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
                title={t('Cart')}
                aria-label={t('Cart')}
              >
                <ShoppingCart className="h-4 w-4" />
                {cartCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white shadow-xs">
                    {cartCount}
                  </span>
                )}
              </Button>
              <div className="relative md:hidden" ref={mobileMenuRef}>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setMobileMenuOpen(o => !o)}
                  className="h-9 w-9 rounded-full relative"
                  title={t('Profile')}
                  aria-label={t('Profile menu')}
                  aria-expanded={mobileMenuOpen}
                >
                  <User className="h-4 w-4" />
                </Button>
                {mobileMenuOpen && (
                  <div className="absolute right-0 top-full mt-2 z-50 w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5">
                    {profileMenuItems.map(item => {
                      const ItemIcon = item.icon;
                      return (
                        <button
                          key={item.path}
                          onClick={() => { navigate(item.path); setMobileMenuOpen(false); }}
                          className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-primary transition-colors text-left"
                        >
                          <ItemIcon className="h-4 w-4 shrink-0" />
                          <span className="flex-1">{t(item.label)}</span>
                          {item.badge > 0 && (
                            <span className="text-[10px] font-bold bg-primary-tint text-primary rounded-full px-1.5 py-0.5">{item.badge}</span>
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
                title={t('Logout')}
              >
                <LogOut className="h-4 w-4" />
              </Button>
              <ConfirmDialog
                open={logoutConfirmOpen}
                message={t('Are you sure you want to log out?')}
                confirmLabel={t('Log Out')}
                cancelLabel={t('Cancel')}
                onCancel={() => setLogoutConfirmOpen(false)}
                onConfirm={() => {
                  setLogoutConfirmOpen(false);
                  logout();
                  navigate('/auth');
                }}
              />
            </div>
          ) : (
            <>
              {!location.pathname.startsWith('/catalogue') && !location.pathname.startsWith('/product/') && (
                <Button variant="ghost" size="sm" onClick={() => navigate('/catalogue')} className="h-9 font-bold">
                  <Package className="h-4 w-4 mr-1" />
                  {t('Catalogue')}
                </Button>
              )}
              {location.pathname !== '/auth' && (
                // Redundant on the auth page itself — you're already there.
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate('/auth', { state: { from: location } })}
                  className="h-9 font-bold"
                >
                  <LogIn className="h-4 w-4 mr-1" />
                  {t('Sign In')}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
}
