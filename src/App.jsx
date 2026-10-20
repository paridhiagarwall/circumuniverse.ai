import { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Outlet, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CartProvider } from './contexts/CartContext';
import { LangProvider } from './lib/i18n';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import TopBar from './components/layout/TopBar';
import PlanBanner from './components/PlanBanner';
import { getStore, applyBrandColor } from './lib/storefront';
import Footer from './components/layout/Footer';
import BottomNav from './components/layout/BottomNav';
import PrintGuard from './components/PrintGuard';
import CircumlyWidget from './components/CircumlyWidget';

// Pages. Auth, Home and Discover are the actual entry points a visitor can
// land on at "/" (see RootRoute below: logged in -> Home, logged out with
// no store session -> Discover, logged out with a store session -> Auth)
// and stay in the main bundle so the first screen never waits on a network
// round-trip. Every
// other page is route-split (issue #123: a single ~9.6MB bundle,
// chunkSizeWarningLimit raised specifically to silence Vite's warning about
// it rather than fix it) so a customer placing an order downloads
// Checkout's code, not Admin's.
import Auth from './pages/Auth';
import Home from './pages/Home';
import Discover from './pages/Discover';
const ProductCatalogue = lazy(() => import('./pages/ProductCatalogue'));
const PopularProducts = lazy(() => import('./pages/PopularProducts'));
const ProductDetails = lazy(() => import('./pages/ProductDetails'));
const CompareProducts = lazy(() => import('./pages/CompareProducts'));
const RequirementCart = lazy(() => import('./pages/RequirementCart'));
const AddRequirement = lazy(() => import('./pages/AddRequirement'));
const Checkout = lazy(() => import('./pages/Checkout'));
const OrderConfirmation = lazy(() => import('./pages/OrderConfirmation'));
const MyOrders = lazy(() => import('./pages/MyOrders'));
const OrderDetails = lazy(() => import('./pages/OrderDetails'));
const Invoice = lazy(() => import('./pages/Invoice'));
const Help = lazy(() => import('./pages/Help'));
const UserGuide = lazy(() => import('./pages/UserGuide'));
const Analytics = lazy(() => import('./pages/Analytics'));
const AccountSettings = lazy(() => import('./pages/AccountSettings'));
const Admin = lazy(() => import('./pages/Admin'));
const AdminProducts = lazy(() => import('./pages/AdminProducts'));
const AdminCategories = lazy(() => import('./pages/AdminCategories'));
const AdminProductImport = lazy(() => import('./pages/AdminProductImport'));
const AdminAuditLog = lazy(() => import('./pages/AdminAuditLog'));
const AdminUsers = lazy(() => import('./pages/AdminUsers'));
const AdminSettings = lazy(() => import('./pages/AdminSettings'));
const LegalPage = lazy(() => import('./pages/LegalPage'));
const AdminSupport = lazy(() => import('./pages/AdminSupport'));
const AdminQuotations = lazy(() => import('./pages/AdminQuotations'));
const AdminOutOfStock = lazy(() => import('./pages/AdminOutOfStock'));
const AdminRoles = lazy(() => import('./pages/AdminRoles'));
const AdminCustomerGroups = lazy(() => import('./pages/AdminCustomerGroups'));
const AdminCustomers = lazy(() => import('./pages/AdminCustomers'));
const Wishlist = lazy(() => import('./pages/Wishlist'));
const WorkspaceNew = lazy(() => import('./pages/WorkspaceNew'));
const PlatformAdmin = lazy(() => import('./pages/PlatformAdmin'));
const Storefront = lazy(() => import('./pages/Storefront'));
const NotFound = lazy(() => import('./pages/NotFound'));

// Same loading state ProtectedRoute already shows while auth is resolving —
// reused here so a lazy chunk downloading looks identical, not like a second,
// different kind of loading state.
function RouteFallback() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="text-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin mx-auto mb-4" />
        <p className="text-slate-500 text-sm font-medium">Loading...</p>
      </div>
    </div>
  );
}

function AppLayout() {
  // The auth page now has its own branding panel (logo, tagline, bullets) —
  // the full marketing Footer below it repeated the exact same content,
  // which read as redundant clutter on a login screen.
  const { pathname } = useLocation();
  // A page reload mid-visit keeps the store's colour.
  useEffect(() => { applyBrandColor(getStore()?.brand?.primaryColor); }, []);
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
      <PlanBanner />
      <main className="page-container">
        <Suspense fallback={<RouteFallback />}>
          <Outlet />
        </Suspense>
      </main>
      {!isAuthPage && !isCheckoutPage && <Footer />}
      {hasStickyMobileBar && <div className="h-24 md:hidden" aria-hidden="true" />}
      <BottomNav />
      <CircumlyWidget />
    </>
  );
}

// Helper to wrap a page element with ProtectedRoute
const P = (element) => <ProtectedRoute>{element}</ProtectedRoute>;

// "/" for a visitor with no active store session and not logged in shows
// Discover instead of bouncing straight to /auth — that's the one path a
// brand-new visitor actually has to find a business. Anyone already
// authenticated, or with a store session (arrived via /t/:slug), keeps
// today's exact behaviour.
function RootRoute() {
  const { user, loading } = useAuth();
  if (!loading && !user && !getStore()) return <Discover />;
  return <ProtectedRoute><Home /></ProtectedRoute>;
}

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
              <Route path="/workspace/new" element={P(<WorkspaceNew />)} />
              <Route path="/platform" element={<PlatformAdmin />} />
              <Route path="/t/:slug" element={<Storefront />} />
              <Route path="/discover" element={<Discover />} />

              <Route path="/terms" element={<LegalPage doc="terms" />} />
              <Route path="/privacy" element={<LegalPage doc="privacy" />} />
              {/* Public: catalogue browsing for guests (issue #106) */}
              {/* Protected routes */}
              <Route path="/" element={<RootRoute />} />
              <Route path="/catalogue" element={<ProductCatalogue />} />
              <Route path="/catalogue/:categoryId" element={<ProductCatalogue />} />
              <Route path="/popular-products" element={<PopularProducts />} />
              <Route path="/product/:id" element={<ProductDetails />} />
              <Route path="/compare" element={P(<CompareProducts />)} />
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
              <Route path="/wishlist" element={P(<Wishlist />)} />
              <Route path="/admin" element={<AdminRoute><Admin /></AdminRoute>} />
              <Route path="/admin/products" element={<AdminRoute><AdminProducts /></AdminRoute>} />
              <Route path="/admin/categories" element={<AdminRoute><AdminCategories /></AdminRoute>} />
              <Route path="/admin/products/import" element={<AdminRoute><AdminProductImport /></AdminRoute>} />
              <Route path="/admin/audit-log" element={<AdminRoute><AdminAuditLog /></AdminRoute>} />
              <Route path="/admin/users" element={<AdminRoute><AdminUsers /></AdminRoute>} />
              <Route path="/admin/settings" element={<AdminRoute><AdminSettings /></AdminRoute>} />
              <Route path="/admin/support" element={<AdminRoute><AdminSupport /></AdminRoute>} />
              <Route path="/admin/quotations" element={<AdminRoute><AdminQuotations /></AdminRoute>} />
              <Route path="/admin/out-of-stock" element={<AdminRoute><AdminOutOfStock /></AdminRoute>} />
              <Route path="/admin/customers" element={<AdminRoute><AdminCustomers /></AdminRoute>} />
              <Route path="/admin/roles" element={<AdminRoute><AdminRoles /></AdminRoute>} />
              <Route path="/admin/customer-groups" element={<AdminRoute><AdminCustomerGroups /></AdminRoute>} />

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
