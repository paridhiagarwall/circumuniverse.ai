import { createContext, useState, useContext, useEffect } from 'react';
import { apiFetch } from '../lib/api';
import { takePrefetched } from '../lib/prefetch';
import { useAuth } from './AuthContext';
import { getStore } from '../lib/storefront';
import { cartLineUnitPrice } from '../lib/pricing';

const CartContext = createContext();

export function CartProvider({ children }) {
  const { user, adoptToken } = useAuth();
  // One combined cart — order type (Order Now vs. Schedule for Later) is no
  // longer a property of what's IN the cart, it's chosen once at checkout.
  // CartItem.orderType still exists server-side (NOT NULL column) but is
  // vestigial now; addToCart always writes 'now' to it and nothing here
  // reads it back.
  const [cart, setCart] = useState([]);
  // Starts true: on a hard refresh, cart is an empty array until this
  // resolves — a consumer that redirects on an "empty" cart (e.g. Checkout's
  // own effect) needs to know that's a real empty cart, not just "hasn't
  // loaded yet", or it'll bounce a refreshed page with real items away
  // before the fetch below even completes.
  const [cartLoading, setCartLoading] = useState(true);

  // Load cart from API when user logs in
  useEffect(() => {
    if (user) {
      setCartLoading(true);
      takePrefetched('/cart')
        .then(data => setCart(data))
        .catch(err => console.error('Failed to load cart:', err))
        .finally(() => setCartLoading(false));
    } else {
      setCart([]);
      setCartLoading(false);
    }
  }, [user]);

  const addToCart = async (item) => {
    if (!user) {
      // Offline mode
      const existing = cart.find(i => (item.id && i.productId === item.id) || (i.id === item.id && i.type === item.type));
      setCart(prev => {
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
      // Discovering a business and adding its first item is the moment an
      // already-logged-in account actually becomes a customer of it — the
      // active session is still scoped to whichever workspace it last
      // joined/switched to, so a mismatch here means "never joined this
      // one yet." Mirrors what registerUser already does for a brand-new
      // account via tenantSlug (see workspaceController.js joinWorkspace).
      const store = getStore();
      if (store?.slug && user.workspace?.slug !== store.slug) {
        const { token } = await apiFetch('/workspaces/join', {
          method: 'POST',
          body: JSON.stringify({ tenantSlug: store.slug })
        });
        await adoptToken(token);
      }

      const payload = {
        productId: item.type === 'catalog' ? item.id : undefined,
        type: item.type === 'catalog' ? 'product' : 'custom',
        nameEn: item.nameEn || item.name,
        nameHi: item.nameHi || item.name,
        price: item.price,
        qty: item.qty || 1,
        // Vestigial — see CartItem.js. Always 'now', never read back.
        orderType: 'now',
        attachmentUrl: item.attachmentUrl || undefined
      };

      await apiFetch('/cart', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      // Reload cart to get proper IDs
      const data = await apiFetch('/cart');
      setCart(data);

    } catch (err) {
      console.error('Failed to add to cart:', err);
      throw err;
    }
  };

  const updateQty = async (id, type, newQty) => {
    if (newQty < 1) {
      return removeFromCart(id, type);
    }

    if (!user) {
      setCart(prev => prev.map(i => i.id === id ? { ...i, qty: newQty } : i));
      return;
    }

    try {
      await apiFetch(`/cart/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ qty: newQty })
      });
      setCart(prev => prev.map(i => i.id === id ? { ...i, qty: newQty } : i));
    } catch (err) {
      console.error('Failed to update qty:', err);
      throw err;
    }
  };

  const removeFromCart = async (id, type) => {
    if (!user) {
      setCart(prev => prev.filter(i => i.id !== id));
      return;
    }

    try {
      await apiFetch(`/cart/${id}`, { method: 'DELETE' });
      setCart(prev => prev.filter(i => i.id !== id));
    } catch (err) {
      console.error('Failed to remove item:', err);
      throw err;
    }
  };

  const clearCart = async () => {
    if (!user) {
      setCart([]);
      return;
    }

    // Backend doesn't have a clear cart endpoint, we can delete one by one.
    // allSettled (not all) so a single failed DELETE doesn't leave every other
    // already-deleted item stuck in local state out of sync with the server.
    const results = await Promise.allSettled(cart.map(item => apiFetch(`/cart/${item.id}`, { method: 'DELETE' })));
    const removedIds = new Set(cart.filter((_, i) => results[i].status === 'fulfilled').map(item => item.id));
    setCart(prev => prev.filter(i => !removedIds.has(i.id)));

    const failed = results.filter(r => r.status === 'rejected');
    if (failed.length) {
      console.error('Failed to clear cart:', failed.length, 'of', cart.length, 'items');
      throw new Error(`Failed to clear ${failed.length} cart item(s)`);
    }
  };

  const getEstimatedTotal = () => cart.reduce((total, item) => total + ((cartLineUnitPrice(item) || 0) * item.qty), 0);

  return (
    <CartContext.Provider value={{
      cart,
      cartLoading,
      addToCart,
      updateQty,
      removeFromCart,
      clearCart,
      getEstimatedTotal,
      // Total quantity across the cart, not the number of distinct rows —
      // otherwise clicking "+" on a product already in the cart (qty goes up,
      // row count doesn't) never moves the header badge, which is exactly
      // what looked like "adding does nothing."
      cartCount: cart.reduce((sum, item) => sum + (item.qty || 0), 0)
    }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
