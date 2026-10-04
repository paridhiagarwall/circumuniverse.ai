import { NavLink } from 'react-router-dom';
import { Home, LayoutGrid, BarChart2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useLang } from '../../lib/i18n';

export default function BottomNav() {
  const { user } = useAuth();
  const { t } = useLang();

  const navItems = [
    {
      to: '/',
      icon: <Home size={20} strokeWidth={2} />,
      label: 'Home'
    },
    {
      to: '/analytics',
      icon: <BarChart2 size={20} strokeWidth={2} />,
      label: 'Dashboard'
    },
    {
      to: '/catalogue',
      icon: <LayoutGrid size={20} strokeWidth={2} />,
      label: 'Catalogue'
    }
  ];

  // Every one of these routes is behind ProtectedRoute — showing it while logged
  // out (e.g. on /auth) just bounces back on tap, same reasoning as TopBar/Footer.
  if (!user) return null;

  return (
    <nav
      aria-label={t('Bottom navigation')}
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
                ? 'bg-primary text-white shadow-xs hover:bg-primary hover:text-white'
                : 'bg-transparent text-slate-500 hover:bg-primary hover:text-white'
            }`
          }
        >
          {item.icon}
          {/* nowrap + ellipsis so "Dashboard" truncates gracefully on a
              narrow phone instead of wrapping to a second line and
              throwing off the row's vertical alignment. */}
          <span className="text-[10px] font-medium leading-none max-w-full truncate">
            {t(item.label)}
          </span>
        </NavLink>
      ))}
    </nav>
  );
}
