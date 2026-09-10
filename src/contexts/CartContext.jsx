import { createContext, useState, useContext, useEffect } from 'react';
import { apiFetch } from '../lib/api';
import { useAuth } from './AuthContext';

const CartContext = createContext();

export function CartProvider({ children }) {
  const { user } = useAuth();
  const [nowCart, setNowCart] = useState([]);
  const [laterCart, setLaterCart] = useState([]);
  const [orderType, setOrderType] = useState('now');
  // Starts true: on a hard refresh, nowCart/laterCart are empty arrays until
  // this resolves — a consumer that redirects on an "empty" cart (e.g.
  // Checkout's own effect) needs to know that's a real empty cart, not just
  // "hasn't loaded yet", or it'll bounce a refreshed page with real items
  // away before the fetch below even completes.
  const [cartLoading, setCartLoading] = useState(true);

  // Load cart from API when user logs in
  useEffect(() => {
    if (user) {
      setCartLoading(true);
      apiFetch('/cart')
        .then(data => {
          setNowCart(data.filter(i => i.orderType === 'now'));
          setLaterCart(data.filter(i => i.orderType === 'later'));
        })
        .catch(err => console.error('Failed to load cart:', err))
        .finally(() => setCartLoading(false));
    } else {
      setNowCart([]);
      setLaterCart([]);
      setCartLoading(false);
    }
  }, [user]);

  const getActiveCart = () => orderType === 'now' ? nowCart : laterCart;
  const setActiveCart = (fn) => orderType === 'now' ? setNowCart(fn) : setLaterCart(fn);

  const addToCart = async (item) => {
    const active = getActiveCart();
    const existing = active.find(i => (item.id && i.productId === item.id) || (i.id === item.id && i.type === item.type));
    
    if (!user) {
      // Offline mode
      setActiveCart(prev => {
        if (existing) {
          return prev.map(i =>
            i.id === item.id && i.type === item.type
              ? { ...i, qty: i.qty + (item.qty || 1) }
              : i
          );
        }
        return [...prev, { ...item, qty: item.qty || 1 }];
      });
      return;
    }

    try {
      const payload = {
        productId: item.type === 'catalog' ? item.id : undefined,
        type: item.type === 'catalog' ? 'product' : 'custom',
        nameEn: item.nameEn || item.name,
        nameHi: item.nameHi || item.name,
        price: item.price,
        qty: item.qty || 1,
        orderType,
        attachmentUrl: item.attachmentUrl || undefined
      };

      await apiFetch('/cart', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      
      // Reload cart to get proper IDs
      const data = await apiFetch('/cart');
      setNowCart(data.filter(i => i.orderType === 'now'));
      setLaterCart(data.filter(i => i.orderType === 'later'));

    } catch (err) {
      console.error('Failed to add to cart:', err);
      throw err;
    }
  };

  const updateQty = async (id, type, newQty, cartType = orderType) => {
    if (newQty < 1) {
      return removeFromCart(id, type, cartType);
    }
    
    if (!user) {
      const setter = cartType === 'now' ? setNowCart : setLaterCart;
      setter(prev => prev.map(i => i.id === id ? { ...i, qty: newQty } : i));
      return;
    }

    try {
      await apiFetch(`/cart/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ qty: newQty })
      });
      const setter = cartType === 'now' ? setNowCart : setLaterCart;
      setter(prev => prev.map(i => i.id === id ? { ...i, qty: newQty } : i));
    } catch (err) {
      console.error('Failed to update qty:', err);
      throw err;
    }
  };

  const removeFromCart = async (id, type, cartType = orderType) => {
    if (!user) {
      const setter = cartType === 'now' ? setNowCart : setLaterCart;
      setter(prev => prev.filter(i => i.id !== id));
      return;
    }

    try {
      await apiFetch(`/cart/${id}`, { method: 'DELETE' });
      const setter = cartType === 'now' ? setNowCart : setLaterCart;
      setter(prev => prev.filter(i => i.id !== id));
    } catch (err) {
      console.error('Failed to remove item:', err);
      throw err;
    }
  };

  const clearCart = async (cartType = orderType) => {
    if (!user) {
      if (cartType === 'now') setNowCart([]);
      else setLaterCart([]);
      return;
    }

    // Backend doesn't have a clear cart endpoint, we can delete one by one.
    // allSettled (not all) so a single failed DELETE doesn't leave every other
    // already-deleted item stuck in local state out of sync with the server.
    const c = cartType === 'now' ? nowCart : laterCart;
    const results = await Promise.allSettled(c.map(item => apiFetch(`/cart/${item.id}`, { method: 'DELETE' })));
    const removedIds = new Set(c.filter((_, i) => results[i].status === 'fulfilled').map(item => item.id));
    const setter = cartType === 'now' ? setNowCart : setLaterCart;
    setter(prev => prev.filter(i => !removedIds.has(i.id)));

    const failed = results.filter(r => r.status === 'rejected');
    if (failed.length) {
      console.error('Failed to clear cart:', failed.length, 'of', c.length, 'items');
      throw new Error(`Failed to clear ${failed.length} cart item(s)`);
    }
  };

  const getEstimatedTotal = (cartType = orderType) => {
    const c = cartType === 'now' ? nowCart : laterCart;
    return c.reduce((total, item) => total + ((item.price || 0) * item.qty), 0);
  };

  const activeCart = getActiveCart();
  const totalCartCount = nowCart.length + laterCart.length;

  return (
    <CartContext.Provider value={{
      cart: activeCart,
      nowCart,
      laterCart,
      cartLoading,
      addToCart,
      updateQty,
      removeFromCart,
      clearCart,
      getEstimatedTotal,
      cartCount: totalCartCount,
      nowCartCount: nowCart.length,
      laterCartCount: laterCart.length,
      orderType,
      setOrderType
    }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
