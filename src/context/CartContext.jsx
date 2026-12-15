import { useEffect, useState } from 'react';
import { CartContext } from './useCart';

const CART_KEY = 'pingui_cart_v1';
const DELIVERY_FEE = 3500;
const FREE_SHIPPING_THRESHOLD = 25000;

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      const saved = localStorage.getItem(CART_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [toast, setToast] = useState(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(() => Date.now());

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch {
      // ignore storage quota errors
    }
  }, [items]);

  const showToast = (message, tone = 'success') => {
    setToast({ id: Date.now(), message, tone });
  };

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(timer);
  }, [toast]);

  const addProduct = (product, quantity = 1, selectedFlavors = []) => {
    const flavorKey = selectedFlavors.length
      ? `::${[...selectedFlavors].sort().join(',')}`
      : '';
    const key = `product:${product.id}${flavorKey}`;

    setItems((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) =>
          i.key === key ? { ...i, quantity: i.quantity + quantity } : i,
        );
      }
      return [
        ...prev,
        {
          key,
          type: 'product',
          productId: product.id,
          name: product.name,
          price: product.price,
          emoji: product.emoji || '🥐',
          imageUrl: product.imageUrl || '',
          tag: product.tag || product.category || 'Obrador',
          selectedFlavors,
          quantity,
        },
      ];
    });
    setLastUpdatedAt(Date.now());
    showToast(`Agregado al carrito: ${product.name}`);
  };

  const addFlavor = (flavor, quantity = 1) => {
    const key = `flavor:${flavor.id}`;
    setItems((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) =>
          i.key === key ? { ...i, quantity: i.quantity + quantity } : i,
        );
      }
      return [
        ...prev,
        {
          key,
          type: 'flavor',
          flavorId: flavor.id,
          name: `Bocadillo ${flavor.name}`,
          price: flavor.unitPrice || 4800,
          emoji: '🥟',
          tag: 'Sabor Individual',
          selectedFlavors: [flavor.name],
          quantity,
        },
      ];
    });
    setLastUpdatedAt(Date.now());
    showToast(`Agregado: Bocadillo ${flavor.name}`);
  };

  const updateQuantity = (key, nextQty) => {
    setLastUpdatedAt(Date.now());
    if (nextQty <= 0) {
      setItems((prev) => prev.filter((i) => i.key !== key));
      return;
    }
    setItems((prev) =>
      prev.map((i) => (i.key === key ? { ...i, quantity: nextQty } : i)),
    );
  };

  const removeItem = (key) => {
    setLastUpdatedAt(Date.now());
    setItems((prev) => prev.filter((i) => i.key !== key));
  };

  const clearCart = () => {
    setLastUpdatedAt(Date.now());
    setItems([]);
  };

  const itemCount = items.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = items.reduce(
    (acc, item) => acc + item.price * item.quantity,
    0,
  );
  const deliveryFee =
    subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : DELIVERY_FEE;

  return (
    <CartContext.Provider
      value={{
        items,
        itemCount,
        subtotal,
        deliveryFee,
        freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
        lastUpdatedAt,
        addProduct,
        addFlavor,
        updateQuantity,
        removeItem,
        clearCart,
        showToast,
      }}
    >
      {children}
      {toast && (
        <div
          key={toast.id}
          className={`pingui-toast pingui-toast--${toast.tone}`}
          role="status"
          aria-live="polite"
        >
          <span>{toast.tone === 'error' ? '⚠️' : '🐧'}</span>
          <p>{toast.message}</p>
        </div>
      )}
    </CartContext.Provider>
  );
}
