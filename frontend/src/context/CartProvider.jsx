import { useMemo, useSyncExternalStore } from 'react';
import { useAuth } from './AuthContext';
import { CartContext } from './useCart';
import { cartKey, createCartStore } from '../utils/cart';

export default function CartProvider({ children }) {
  const { user, loading } = useAuth();
  const key = loading ? null : cartKey(user);
  const store = useMemo(() => createCartStore(key), [key]);
  const items = useSyncExternalStore(store.subscribe, store.snapshot);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider value={{
      items, count, loading, ready: Boolean(key),
      add: store.add, decrease: store.decrease, remove: store.remove,
    }}>
      {children}
    </CartContext.Provider>
  );
}
