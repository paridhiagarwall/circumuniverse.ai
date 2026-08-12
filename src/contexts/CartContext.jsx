import { createContext, useState, useContext } from 'react';

const CartContext = createContext();

const emptyCart = () => [];

export function CartProvider({ children }) {
  // Two independent carts
  const [nowCart, setNowCart] = useState([]);
  const [laterCart, setLaterCart] = useState([]);

  // Global order intent — determines which cart is 'active'
  const [orderType, setOrderType] = useState('now');

  const getActiveCart = () => orderType === 'now' ? nowCart : laterCart;
  const setActiveCart = (fn) => orderType === 'now' ? setNowCart(fn) : setLaterCart(fn);

  const addToCart = (item) => {
    setActiveCart(prev => {
      const existing = prev.find(i => i.id === item.id && i.type === item.type);
      if (existing) {
        return prev.map(i =>
          i.id === item.id && i.type === item.type
            ? { ...i, qty: i.qty + (item.qty || 1) }
            : i
        );
      }
      return [...prev, { ...item, qty: item.qty || 1 }];
    });
  };

  const updateQty = (id, type, newQty, cartType = orderType) => {
    if (newQty < 1) return;
    const setter = cartType === 'now' ? setNowCart : setLaterCart;
    setter(prev => prev.map(i =>
      i.id === id && i.type === type ? { ...i, qty: newQty } : i
    ));
  };

  const removeFromCart = (id, type, cartType = orderType) => {
    const setter = cartType === 'now' ? setNowCart : setLaterCart;
    setter(prev => prev.filter(i => !(i.id === id && i.type === type)));
  };

  const clearCart = (cartType = orderType) => {
    if (cartType === 'now') setNowCart([]);
    else setLaterCart([]);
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
