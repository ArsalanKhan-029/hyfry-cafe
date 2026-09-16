"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { MenuItem } from "@/lib/menu";
import { discountedPrice } from "@/lib/menu";
import { isMode, type Mode } from "@/lib/modes";
import { getCookie, setCookie, deleteCookie, getDeviceId } from "@/lib/device";
import {
  linkDevice,
  getOrdersByPhone,
  getPublicSettings,
  type TrackedOrder,
} from "@/lib/supabase";
import type { ShopSettings } from "@/lib/shop";

export type CartLine = { item: MenuItem; qty: number };

const DEFAULT_SETTINGS: ShopSettings = {
  isOpen: true,
  deliveryRadiusKm: 6,
  closedMessage: "The cafe is currently closed. Please come back soon!",
  hero_image_url: null,
  adminWhatsapp: "9885004060",
};

type StoreContextValue = {
  // menu
  menuItems: MenuItem[];
  // live shop settings
  settings: ShopSettings;
  // mode
  mode: Mode | null;
  setMode: (m: Mode) => void;
  clearMode: () => void;
  // cart
  lines: CartLine[];
  totalCount: number;
  totalPrice: number;
  add: (item: MenuItem) => void;
  remove: (id: string) => void;
  clear: (id: string) => void;
  emptyCart: () => void;
  // cart drawer
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  // identity
  deviceId: string;
  identityPhone: string | null;
  setIdentityPhone: (phone: string | null) => void;
  // tracked orders
  trackedOrders: TrackedOrder[];
  refreshTracked: () => Promise<void>;
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({
  initialItems,
  initialSettings,
  children,
}: {
  initialItems: MenuItem[];
  initialSettings: ShopSettings;
  children: React.ReactNode;
}) {
  const [menuItems] = useState<MenuItem[]>(initialItems);
  const [settings, setSettings] = useState<ShopSettings>(initialSettings);
  const [mode, setModeState] = useState<Mode | null>(null);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [deviceId, setDeviceId] = useState("");
  const [identityPhone, setIdentityPhoneState] = useState<string | null>(null);
  const [trackedOrders, setTrackedOrders] = useState<TrackedOrder[]>([]);

  // hydrate from cookies on mount
  useEffect(() => {
    setDeviceId(getDeviceId());
    const savedMode = getCookie("hyfry_mode");
    if (isMode(savedMode)) setModeState(savedMode);

    const cartCookie = getCookie("hyfry_cart");
    if (cartCookie) {
      try {
        const parsed: { id: string; qty: number }[] = JSON.parse(cartCookie);
        const restored: CartLine[] = [];
        for (const line of parsed) {
          const item = initialItems.find((i) => i.id === line.id);
          if (item && line.qty > 0) restored.push({ item, qty: line.qty });
        }
        setLines(restored);
      } catch {
        // corrupt cookie, ignore
      }
    }

    const savedPhone = getCookie("hyfry_phone");
    if (savedPhone) setIdentityPhoneState(savedPhone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // keep shop settings live (open/closed, radius, hero) — poll every 30s
  useEffect(() => {
    let cancelled = false;
    const pull = async () => {
      const s = await getPublicSettings();
      if (!cancelled) setSettings(s);
    };
    pull();
    const t = setInterval(pull, 30000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  // persist mode
  const setMode = useCallback((m: Mode) => {
    setModeState(m);
    setCookie("hyfry_mode", m, 30);
  }, []);

  const clearMode = useCallback(() => {
    setModeState(null);
    deleteCookie("hyfry_mode");
  }, []);

  // persist cart to cookie whenever it changes
  useEffect(() => {
    setCookie(
      "hyfry_cart",
      JSON.stringify(lines.map((l) => ({ id: l.item.id, qty: l.qty }))),
      7
    );
  }, [lines]);

  const setIdentityPhone = useCallback(
    (phone: string | null) => {
      setIdentityPhoneState(phone);
      if (phone) {
        setCookie("hyfry_phone", phone, 30);
        linkDevice(phone, getDeviceId()).catch(() => {});
      } else {
        deleteCookie("hyfry_phone");
      }
    },
    []
  );

  const refreshTracked = useCallback(async () => {
    const phone = getCookie("hyfry_phone");
    if (!phone) {
      setTrackedOrders([]);
      return;
    }
    try {
      const orders = await getOrdersByPhone(phone);
      setTrackedOrders(orders);
    } catch {
      setTrackedOrders([]);
    }
  }, []);

  // poll tracked orders every 15s while there's a linked phone
  useEffect(() => {
    if (!identityPhone) {
      setTrackedOrders([]);
      return;
    }
    refreshTracked();
    const t = setInterval(refreshTracked, 15000);
    return () => clearInterval(t);
  }, [identityPhone, refreshTracked]);

  const value = useMemo<StoreContextValue>(() => {
    const totalCount = lines.reduce((s, l) => s + l.qty, 0);
    const totalPrice = lines.reduce(
      (s, l) => s + l.qty * discountedPrice(l.item, mode ?? "dinein"),
      0
    );

    return {
      menuItems,
      settings,
      mode,
      setMode,
      clearMode,
      lines,
      totalCount,
      totalPrice,
      add: (item) =>
        setLines((prev) => {
          const existing = prev.find((l) => l.item.id === item.id);
          if (existing) {
            return prev.map((l) =>
              l.item.id === item.id ? { ...l, qty: l.qty + 1 } : l
            );
          }
          return [...prev, { item, qty: 1 }];
        }),
      remove: (id) =>
        setLines((prev) =>
          prev
            .map((l) => (l.item.id === id ? { ...l, qty: l.qty - 1 } : l))
            .filter((l) => l.qty > 0)
        ),
      clear: (id) => setLines((prev) => prev.filter((l) => l.item.id !== id)),
      emptyCart: () => setLines([]),
      isCartOpen,
      openCart: () => setIsCartOpen(true),
      closeCart: () => setIsCartOpen(false),
      deviceId,
      identityPhone,
      setIdentityPhone,
      trackedOrders,
      refreshTracked,
    };
  }, [
    menuItems,
    settings,
    mode,
    setMode,
    clearMode,
    lines,
    isCartOpen,
    deviceId,
    identityPhone,
    setIdentityPhone,
    trackedOrders,
    refreshTracked,
  ]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}
