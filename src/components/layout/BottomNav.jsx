import { NavLink } from 'react-router-dom';
import { Home, Package, LayoutGrid, ShoppingCart, HelpCircle, User } from 'lucide-react';
import { useLang } from '../../contexts/LangContext';
import { useAuth } from '../../contexts/AuthContext';

export default function BottomNav() {
  const { lang } = useLang();
  const { user } = useAuth();

  const navItems = [
    {
      to: '/',
      icon: <Home size={22} strokeWidth={2} />,
      labelEn: 'Home',
      labelHi: 'होम'
    },
    {
      to: '/orders',
      icon: <Package size={22} strokeWidth={2} />,
      labelEn: 'Orders',
      labelHi: 'ऑर्डर'
    },
    {
      to: '/cart',
      icon: <ShoppingCart size={22} strokeWidth={2} />,
      labelEn: 'Requirement',
      labelHi: 'जरूरत'
    },
    {
      to: '/catalogue',
      icon: <LayoutGrid size={22} strokeWidth={2} />,
      labelEn: 'Catalogue',
      labelHi: 'कैटलॉग'
    },
    {
      to: '/help',
      icon: <HelpCircle size={22} strokeWidth={2} />,
      labelEn: 'Help',
      labelHi: 'मदद'
    },
    {
      to: '/account',
      icon: <User size={22} strokeWidth={2} />,
      labelEn: 'Account',
      labelHi: 'खाता'
    }
  ];

  // Every one of these routes is behind ProtectedRoute — showing it while logged
  // out (e.g. on /auth) just bounces back on tap, same reasoning as TopBar/Footer.
  if (!user) return null;

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 bg-white border-t border-border z-50 md:hidden flex justify-around items-center h-[64px] px-2 shadow-[0_-4px_16px_rgba(15,23,42,0.04)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center h-[90%] w-full px-1 py-1 mx-1 rounded-xl transition-all duration-200 ease-in-out ${
              isActive 
                ? 'bg-[#0B5ED7] text-white shadow-sm hover:bg-[#0B5ED7] hover:text-white' 
                : 'bg-transparent text-slate-500 hover:bg-[#0B5ED7] hover:text-white'
            }`
          }
        >
          {item.icon}
          <span className="text-[11px] font-medium leading-none">
            {lang === 'hi' ? item.labelHi : item.labelEn}
          </span>
        </NavLink>
      ))}
    </nav>
  );
}
