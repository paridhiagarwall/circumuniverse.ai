import { BrowserRouter as Router, Routes, Route, Outlet } from 'react-router-dom';
import { LangProvider } from './contexts/LangContext';
import { AuthProvider } from './contexts/AuthContext';
import { CartProvider } from './contexts/CartContext';
import TopBar from './components/layout/TopBar';
import Footer from './components/layout/Footer';
import BottomNav from './components/layout/BottomNav';

// Pages
import Auth from './pages/Auth';
import Home from './pages/Home';
import ProductCatalogue from './pages/ProductCatalogue';
import ProductDetails from './pages/ProductDetails';
import RequirementCart from './pages/RequirementCart';
import AddRequirement from './pages/AddRequirement';
import Checkout from './pages/Checkout';
import OrderConfirmation from './pages/OrderConfirmation';
import MyOrders from './pages/MyOrders';
import OrderDetails from './pages/OrderDetails';
import Invoice from './pages/Invoice';
import Help from './pages/Help';
import Analytics from './pages/Analytics';
import AccountSettings from './pages/AccountSettings';

function AppLayout() {
  return (
    <>
      <TopBar />
      <main className="page-container">
        <Outlet />
      </main>
      <Footer />
      <BottomNav />
    </>
  );
}

function App() {
  return (
    <LangProvider>
      <AuthProvider>
        <CartProvider>
          <Router>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/auth" element={<Auth />} />
                <Route path="/" element={<Home />} />
                <Route path="/catalogue" element={<ProductCatalogue />} />
                <Route path="/catalogue/:categoryId" element={<ProductCatalogue />} />
                <Route path="/product/:id" element={<ProductDetails />} />
                <Route path="/cart" element={<RequirementCart />} />
                <Route path="/add-requirement" element={<AddRequirement />} />
                <Route path="/checkout" element={<Checkout />} />
                <Route path="/order-confirmation" element={<OrderConfirmation />} />
                <Route path="/orders" element={<MyOrders />} />
                <Route path="/order/:id" element={<OrderDetails />} />
                <Route path="/invoice/:id" element={<Invoice />} />
                <Route path="/help" element={<Help />} />
                <Route path="/analytics" element={<Analytics />} />
                <Route path="/account" element={<AccountSettings />} />
              </Route>
            </Routes>
          </Router>
        </CartProvider>
      </AuthProvider>
    </LangProvider>
  );
}

export default App;
