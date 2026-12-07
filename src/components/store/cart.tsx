"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { bagPrices, noteBag } from "@/app/(store)/actions";

export type CartItem = {
  key: string; // productId|size|color
  productId: string;
  slug: string;
  name: string;
  image: string;
  price: number;
  size: string;
  color: string;
  quantity: number;
};

type CartCtx = {
  items: CartItem[];
  count: number;
  subtotal: number;
  open: boolean;
  setOpen: (v: boolean) => void;
  add: (item: Omit<CartItem, "key" | "quantity">, qty?: number) => void;
  update: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  /** Sets today's prices (from bagPrices or a refused order). */
  reprice: (prices: Record<string, number>) => void;
  /** Asks the store for today's prices, since the bag keeps the price from when each item was added. */
  refreshPrices: () => Promise<void>;
  ready: boolean;
};

const Ctx = createContext<CartCtx | null>(null);
const STORAGE = "bellabare-cart";

export function CartProvider({ signedIn, children }: { signedIn: boolean; children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE);
      if (raw) setItems(JSON.parse(raw));
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE, JSON.stringify(items));
    } catch {}
  }, [items, ready]);

  // For the bag reminder email. Waits for a pause, so quick changes send one request.
  const noted = useRef("[]");
  useEffect(() => {
    if (!ready || !signedIn) return;
    const bag = items.map((i) => ({ key: i.key, quantity: i.quantity }));
    const now = JSON.stringify(bag);
    if (now === noted.current) return;
    const t = setTimeout(() => {
      noted.current = now;
      noteBag(bag).catch(() => {});
    }, 2500);
    return () => clearTimeout(t);
  }, [items, ready, signedIn]);

  const add = useCallback<CartCtx["add"]>((item, qty = 1) => {
    const key = `${item.productId}|${item.size}|${item.color}`;
    setItems((prev) => {
      const found = prev.find((i) => i.key === key);
      if (found) return prev.map((i) => (i.key === key ? { ...i, quantity: Math.min(i.quantity + qty, 10) } : i));
      return [...prev, { ...item, key, quantity: qty }];
    });
    setOpen(true);
  }, []);

  const update = useCallback((key: string, qty: number) => {
    setItems((prev) => (qty <= 0 ? prev.filter((i) => i.key !== key) : prev.map((i) => (i.key === key ? { ...i, quantity: Math.min(qty, 10) } : i))));
  }, []);

  const remove = useCallback((key: string) => setItems((prev) => prev.filter((i) => i.key !== key)), []);
  const clear = useCallback(() => setItems([]), []);

  const reprice = useCallback((prices: Record<string, number>) => {
    setItems((prev) => (prev.some((i) => prices[i.productId] !== undefined && prices[i.productId] !== i.price)
      ? prev.map((i) => (prices[i.productId] !== undefined ? { ...i, price: prices[i.productId] } : i))
      : prev));
  }, []);

  const itemsRef = useRef(items);
  itemsRef.current = items;
  const refreshPrices = useCallback(async () => {
    const ids = [...new Set(itemsRef.current.map((i) => i.productId))];
    if (!ids.length) return;
    try {
      reprice(await bagPrices(ids));
    } catch {
      // Offline or the store is busy: checkout still refuses an order whose total changed
    }
  }, [reprice]);

  // Once, when the bag is read from this browser
  useEffect(() => {
    if (ready) refreshPrices();
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo(
    () => ({
      items,
      count: items.reduce((s, i) => s + i.quantity, 0),
      subtotal: items.reduce((s, i) => s + i.price * i.quantity, 0),
      open,
      setOpen,
      add,
      update,
      remove,
      clear,
      reprice,
      refreshPrices,
      ready,
    }),
    [items, open, add, update, remove, clear, reprice, refreshPrices, ready]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
