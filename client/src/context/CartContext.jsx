import React, { createContext, useContext, useState } from 'react';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  const [bookingMeta, setBookingMeta] = useState(null);

  const addItem = (service) => {
    setItems((prev) => {
      const existing = prev.find((i) => i.serviceId === service.id);
      if (existing) {
        return prev.map((i) =>
          i.serviceId === service.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          serviceId: service.id,
          name: service.name,
          category: service.category,
          itemType: service.itemType || 'service',
          price: Number(service.price || 0),
          quantity: 1,
          discount: 0,
        },
      ];
    });
  };

  const loadFromBooking = ({ bookingItems = [], meta = null }) => {
    setItems(
      bookingItems.map((i) => ({
        serviceId: i.serviceId || i.id,
        name: i.name,
        category: i.category || 'Makeup Services',
        itemType: i.itemType || 'service',
        price: Number(i.price || 0),
        quantity: Math.max(1, Number(i.quantity || 1)),
        discount: 0,
      }))
    );
    setBookingMeta(meta);
  };

  const updateQty = (serviceId, delta) => {
    setItems((prev) =>
      prev
        .map((i) => (i.serviceId === serviceId ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0)
    );
  };

  const updateItemDiscount = (serviceId, discount) => {
    setItems((prev) =>
      prev.map((i) =>
        i.serviceId === serviceId ? { ...i, discount: Math.max(0, Number(discount || 0)) } : i
      )
    );
  };

  const removeItem = (serviceId) => {
    setItems((prev) => prev.filter((i) => i.serviceId !== serviceId));
  };

  const clearCart = () => {
    setItems([]);
    setBookingMeta(null);
  };

  const subtotal = items.reduce(
    (sum, i) => sum + Math.max(0, Number(i.price) * Number(i.quantity) - Number(i.discount || 0)),
    0
  );

  const totalItemsCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        bookingMeta,
        setBookingMeta,
        addItem,
        loadFromBooking,
        updateQty,
        updateItemDiscount,
        removeItem,
        clearCart,
        subtotal,
        totalItemsCount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
