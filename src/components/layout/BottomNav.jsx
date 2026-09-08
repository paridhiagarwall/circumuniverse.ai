import { NavLink } from 'react-router-dom';
import { Home, Package, LayoutGrid, ShoppingCart, HelpCircle, User, BarChart2 } from 'lucide-react';
import { useLang } from '../../contexts/LangContext';
import { useAuth } from '../../contexts/AuthContext';

export default function BottomNav() {
  const { lang } = useLang();
  const { user } = useAuth();

  const navItems = [
    {
      to: '/',
      icon: <Home size={20} strokeWidth={2} />,
      labelEn: 'Home',
      labelHi: 'होम'
    },
    {
      to: '/analytics',
      icon: <BarChart2 size={20} strokeWidth={2} />,
      labelEn: 'Dashboard',
      labelHi: 'डैशबोर्ड'
    },
    {
      to: '/orders',
      icon: <Package size={20} strokeWidth={2} />,
      labelEn: 'Orders',
      labelHi: 'ऑर्डर'
    },
    {
      to: '/cart',
      icon: <ShoppingCart size={20} strokeWidth={2} />,
      labelEn: 'Requirements',
      labelHi: 'ज़रूरतें'
    },
    {
      to: '/catalogue',
      icon: <LayoutGrid size={20} strokeWidth={2} />,
      labelEn: 'Catalogue',
      labelHi: 'कैटलॉग'
    },
    {
      to: '/help',
      icon: <HelpCircle size={20} strokeWidth={2} />,
      labelEn: 'Help',
      labelHi: 'मदद'
    },
    {
      to: '/account',
      icon: <User size={20} strokeWidth={2} />,
      labelEn: 'Account',
      labelHi: 'खाता'
    }
  ];

  // Every one of these routes is behind ProtectedRoute — showing it while logged
  // out (e.g. on /auth) just bounces back on tap, same reasoning as TopBar/Footer.
  if (!user) return null;

  return (
    <nav
      aria-label={lang === 'hi' ? 'निचला नेविगेशन' : 'Bottom navigation'}
      className="fixed bottom-0 left-0 right-0 bg-white border-t border-border z-50 md:hidden flex justify-around items-center h-[64px] px-2 shadow-[0_-4px_16px_rgba(15,23,42,0.04)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center h-[90%] w-full min-w-0 px-0.5 py-1 mx-0.5 rounded-xl transition-all duration-200 ease-in-out ${
              isActive
                ? 'bg-[#0B5ED7] text-white shadow-sm hover:bg-[#0B5ED7] hover:text-white'
                : 'bg-transparent text-slate-500 hover:bg-[#0B5ED7] hover:text-white'
            }`
          }
        >
          {item.icon}
          {/* 7 items now share this bar (was 5) — nowrap + ellipsis so a
              longer label (Dashboard, Requirement) truncates gracefully on
              a narrow phone instead of wrapping to a second line and
              throwing off the row's vertical alignment. */}
          <span className="text-[10px] font-medium leading-none max-w-full truncate">
            {lang === 'hi' ? item.labelHi : item.labelEn}
          </span>
        </NavLink>
      ))}
    </nav>
  );
}
