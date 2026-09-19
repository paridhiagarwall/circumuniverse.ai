import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Outlet, useLocation } from 'react-router-dom';
import { LangProvider } from './contexts/LangContext';
import { AuthProvider } from './contexts/AuthContext';
import { CartProvider } from './contexts/CartContext';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import TopBar from './components/layout/TopBar';
import Footer from './components/layout/Footer';
import BottomNav from './components/layout/BottomNav';
import PrintGuard from './components/PrintGuard';

// Pages
import Auth from './pages/Auth';
import Home from './pages/Home';
import ProductCatalogue from './pages/ProductCatalogue';
import PopularProducts from './pages/PopularProducts';
import ProductDetails from './pages/ProductDetails';
import RequirementCart from './pages/RequirementCart';
import AddRequirement from './pages/AddRequirement';
import Checkout from './pages/Checkout';
import OrderConfirmation from './pages/OrderConfirmation';
import MyOrders from './pages/MyOrders';
import OrderDetails from './pages/OrderDetails';
import Invoice from './pages/Invoice';
import Help from './pages/Help';
import UserGuide from './pages/UserGuide';
import Analytics from './pages/Analytics';
import AccountSettings from './pages/AccountSettings';
import Admin from './pages/Admin';
import AdminProducts from './pages/AdminProducts';
import AdminCategories from './pages/AdminCategories';
import NotFound from './pages/NotFound';

function AppLayout() {
  // The auth page now has its own branding panel (logo, tagline, "Why SNE"
  // bullets) — the full marketing Footer below it repeated the exact same
  // content, which read as redundant clutter on a login screen.
  const { pathname } = useLocation();
  const isAuthPage = pathname === '/auth';
  // Checkout renders its mobile steps as a fixed-position shell pinned between
  // TopBar and BottomNav (so its button bar can never detach mid-scroll) —
  // that removes it from document flow, collapsing <main> to zero height and
  // pulling Footer up to sit behind/through the fixed shell. Hide it here,
  // same as the auth page.
  const isCheckoutPage = pathname === '/checkout';

  // ProductDetails renders its own fixed Add to Cart bar on mobile (pinned
  // above BottomNav) with a spacer sized to clear its OWN page content —
  // but that spacer sits before Footer in the DOM, so it can't push Footer
  // itself clear. Once scrolled to the true page bottom, the fixed bar (and
  // BottomNav) permanently overlay Footer's last ~96px on every product page.
  // A spacer placed after Footer here, at the layout level, is the only place
  // that can actually clear it.
  const hasStickyMobileBar = pathname.startsWith('/product/');

  // React Router doesn't reset scroll on navigation (unlike a full page load) —
  // without this, clicking a link from partway down a long page lands on the
  // new page at that same scroll offset instead of its top.
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  return (
    <>
      {/* On /auth the page is just a small centered card with nothing else on it —
          the empty space around it (page-container caps content at --max-width)
          otherwise reads as broken rather than intentional on wide/tall windows.
          Fixed + negative z-index: purely decorative, never affects layout/flow. */}
      {isAuthPage && <div className="auth-backdrop" aria-hidden="true" />}
      <PrintGuard />
      <TopBar />
      <main className="page-container">
        <Outlet />
      </main>
      {!isAuthPage && !isCheckoutPage && <Footer />}
      {hasStickyMobileBar && <div className="h-24 md:hidden" aria-hidden="true" />}
      <BottomNav />
    </>
  );
}

// Helper to wrap a page element with ProtectedRoute
const P = (element) => <ProtectedRoute>{element}</ProtectedRoute>;

function App() {
  return (
    <LangProvider>
      <AuthProvider>
        <CartProvider>
          <Router>
            <Routes>
              <Route element={<AppLayout />}>
                {/* Public route */}
                <Route path="/auth" element={<Auth />} />

                {/* Protected routes */}
                <Route path="/" element={P(<Home />)} />
                <Route path="/catalogue" element={P(<ProductCatalogue />)} />
                <Route path="/catalogue/:categoryId" element={P(<ProductCatalogue />)} />
                <Route path="/popular-products" element={P(<PopularProducts />)} />
                <Route path="/product/:id" element={P(<ProductDetails />)} />
                <Route path="/cart" element={P(<RequirementCart />)} />
                <Route path="/add-requirement" element={P(<AddRequirement />)} />
                <Route path="/checkout" element={P(<Checkout />)} />
                <Route path="/order-confirmation" element={P(<OrderConfirmation />)} />
                <Route path="/orders" element={P(<MyOrders />)} />
                <Route path="/order/:id" element={P(<OrderDetails />)} />
                <Route path="/invoice/:id" element={P(<Invoice />)} />
                <Route path="/help" element={P(<Help />)} />
                <Route path="/user-guide" element={P(<UserGuide />)} />
                <Route path="/analytics" element={P(<Analytics />)} />
                <Route path="/account" element={P(<AccountSettings />)} />
                <Route path="/admin" element={<AdminRoute><Admin /></AdminRoute>} />
                <Route path="/admin/products" element={<AdminRoute><AdminProducts /></AdminRoute>} />
                <Route path="/admin/categories" element={<AdminRoute><AdminCategories /></AdminRoute>} />

                {/* Fallback for unknown routes */}
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </Router>
        </CartProvider>
      </AuthProvider>
    </LangProvider>
  );
}

export default App;
