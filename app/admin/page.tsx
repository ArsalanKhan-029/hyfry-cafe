"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  LogOut,
  RefreshCw,
  ClipboardList,
  UtensilsCrossed,
  Check,
  X,
  ArrowRight,
  Plus,
  Trash2,
  Save,
  History,
  Upload,
  Loader2,
  Sparkles,
  Crown,
  MapPinned,
  Settings,
  Percent,
  Store,
  Bell,
  BellRing,
  BellOff,
  MessageSquare,
} from "lucide-react";
import Image from "next/image";
import { getCookie, deleteCookie } from "@/lib/device";
import {
  adminGetOrders,
  adminGetHistory,
  adminAcceptOrder,
  adminDeclineOrder,
  adminAdvanceStatus,
  adminUpdateItem,
  adminAddItem,
  adminDeleteItem,
  adminLogout,
  uploadMenuImage,
  adminGetSettings,
  adminUpdateSettings,
  adminDeleteHistory,
  type AdminOrder,
} from "@/lib/supabase";
import type { MenuItem } from "@/lib/menu";
import { MENU_CATEGORIES } from "@/lib/menu";
import type { ShopSettings } from "@/lib/shop";
import { getWhatsAppUrl, formatPhoneDisplay } from "@/lib/delivery";

const STATUS_FLOW: Record<string, { label: string; next: string }> = {
  confirmed: { label: "Start preparing", next: "preparing" },
  preparing: { label: "Out for delivery", next: "out_for_delivery" },
  out_for_delivery: { label: "Mark delivered", next: "delivered" },
};

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  confirmed: "Accepted",
  preparing: "Preparing",
  out_for_delivery: "On the way",
  ready: "Ready",
  delivered: "Delivered",
  cancelled: "Declined",
};

function formatWhatsAppNumber(phone: string): string {
  let cleaned = phone.replace(/\D/g, "");
  if (cleaned.startsWith("0") && cleaned.length === 11) {
    cleaned = cleaned.slice(1);
  }
  if (cleaned.length === 10) {
    cleaned = "91" + cleaned;
  }
  return cleaned;
}

function buildAdminStatusWhatsAppUrl(order: AdminOrder, nextStatus: string): string {
  const shortId = order.id.slice(0, 8);
  const origin = typeof window !== "undefined" ? window.location.origin : "https://hyfrycafe.vercel.app";
  const trackUrl = `${origin}/?track=${encodeURIComponent(order.customer_phone)}`;
  const billUrl = `${origin}/bill/${order.id}?phone=${encodeURIComponent(order.customer_phone)}`;
  const itemsList = order.items.map((i) => `• ${i.qty}x ${i.name}`).join("\n");
  const customerName = order.customer_name || "Valued Customer";

  let body = "";

  if (nextStatus === "confirmed") {
    body = `Dear ${customerName},

Thank you for your order with HYFRY Cafe! ☕🍔

Your order #${shortId} has been ACCEPTED and confirmed. Our kitchen will start preparing it soon.

📋 Order Summary:
${itemsList}

💰 Total Amount: ₹${order.total_amount}
🛵 Mode: ${order.order_mode === "delivery" ? "Delivery" : order.order_mode === "pickup" ? "Pick-up" : "Dine-in"}${
      order.address && order.order_mode === "delivery" ? `\n📍 Delivery Address: ${order.address}` : ""
    }

🧾 View/Download Bill:
${billUrl}

Track your order live:
${trackUrl}

Thank you for choosing HYFRY Cafe!
— HYFRY Cafe, Attapur`;
  } else if (nextStatus === "preparing") {
    body = `Dear ${customerName},

Update regarding your HYFRY Cafe order #${shortId}:

👨‍🍳 Your order is now BEING PREPARED fresh in our kitchen!
Our chefs are getting your food ready. We will notify you once it is dispatched.

Track status:
${trackUrl}

Thank you for your patience!
— HYFRY Cafe`;
  } else if (nextStatus === "out_for_delivery") {
    if (order.order_mode === "delivery") {
      body = `Dear ${customerName},

🚀 Great news! Your HYFRY Cafe order #${shortId} is OUT FOR DELIVERY!

Our delivery partner is on the way to your address:
📍 ${order.address || "Your address"}

Please keep your phone reachable.

Track your order:
${trackUrl}

Enjoy your meal!
— HYFRY Cafe`;
    } else {
      body = `Dear ${customerName},

🎉 Your HYFRY Cafe order #${shortId} is READY!

Your food is packed and ready for you at the cafe counter:
📍 HYFRY Cafe, Attapur
Please show Order #${shortId} to collect.

We look forward to serving you!
— HYFRY Cafe`;
    }
  } else if (nextStatus === "delivered") {
    body = `Dear ${customerName},

Your HYFRY Cafe order #${shortId} has been marked DELIVERED! 🎉

We hope you thoroughly enjoyed your meal. Thank you for dining with us!

We would love to serve you again soon. Have a wonderful day!
— HYFRY Cafe, Attapur`;
  } else {
    body = `Hello ${customerName}, update for your HYFRY order #${shortId}: Status is now ${STATUS_LABEL[nextStatus] ?? nextStatus}.

Track your order:
${trackUrl}

— HYFRY Cafe`;
  }

  const cleanPhone = formatWhatsAppNumber(order.customer_phone);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(body)}`;
}

const EDITABLE_CATEGORIES = MENU_CATEGORIES.filter((c) => c !== "All");

export default function AdminPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [history, setHistory] = useState<AdminOrder[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [tab, setTab] = useState<"orders" | "history" | "menu" | "settings">("orders");
  const [busy, setBusy] = useState(false);
  const seenOrderIds = useRef<Set<string>>(new Set());
  const ordersLoadedOnce = useRef(false);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | "unsupported">(
    "default"
  );

  // notification permission state on load
  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotifPerm(Notification.permission);
    } else {
      setNotifPerm("unsupported");
    }
  }, []);

  function enableNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    Notification.requestPermission().then((p) => {
      setNotifPerm(p);
      if (p === "granted") {
        new Notification("HYFRY Admin", {
          body: "Notifications on — you'll be alerted for every new order.",
        });
      }
    });
  }

  useEffect(() => {
    const t = getCookie("hyfry_admin");
    setToken(t);
    setChecked(true);
    if (!t) router.push("/");
  }, [router]);

  const loadOrders = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    try {
      const fresh = await adminGetOrders(token);
      setOrders(fresh);

      // Chrome notification for each newly-arrived pending order
      // (skipped on the very first load so old pending orders don't spam)
      const isFirstLoad = !ordersLoadedOnce.current;
      ordersLoadedOnce.current = true;
      const newPending = isFirstLoad
        ? []
        : fresh.filter((o) => o.status === "pending" && !seenOrderIds.current.has(o.id));
      for (const o of fresh) seenOrderIds.current.add(o.id);
      if (
        newPending.length > 0 &&
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        for (const o of newPending) {
          const items = o.items.map((i) => `${i.qty}× ${i.name}`).join(", ");
          const n = new Notification("🔔 New order received!", {
            body: `${o.customer_name} · ₹${o.total_amount} · ${o.order_mode}\n${items}`.slice(0, 240),
            tag: o.id,
          });
          n.onclick = () => {
            window.focus();
            n.close();
          };
        }
      }
    } catch {
      deleteCookie("hyfry_admin");
      setToken(null);
      router.push("/");
    } finally {
      setBusy(false);
    }
  }, [token, router]);

  const loadHistory = useCallback(async () => {
    if (!token) return;
    try {
      setHistory(await adminGetHistory(token));
    } catch {
      // ignore
    }
  }, [token]);

  async function handleDeleteHistory(orderId?: string | null) {
    if (!token) return;
    try {
      await adminDeleteHistory(token, orderId ?? null);
      await loadHistory();
    } catch {
      // non-fatal
    }
  }

  useEffect(() => {
    if (!token) return;
    loadOrders();
    const t = setInterval(loadOrders, 10000);
    return () => clearInterval(t);
  }, [token, loadOrders]);

  const [shopSettings, setShopSettings] = useState<ShopSettings | null>(null);

  useEffect(() => {
    if (!token) return;
    if (tab === "history") loadHistory();
    if (tab === "menu" && menu.length === 0) {
      fetch("/api/admin-menu", { cache: "no-store" })
        .then((r) => r.json())
        .then((data) => setMenu(data.items))
        .catch(() => {});
    }
    if (tab === "settings" && !shopSettings) {
      adminGetSettings(token)
        .then(setShopSettings)
        .catch(() => {});
    }
  }, [tab, token, loadHistory, menu.length, shopSettings]);

  async function handleLogout() {
    if (token) await adminLogout(token).catch(() => {});
    deleteCookie("hyfry_admin");
    router.push("/");
  }

  if (!checked || !token) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background text-sm text-muted-foreground">
        Checking admin session…
      </main>
    );
  }

  const pending = orders.filter((o) => o.status === "pending");
  const active = orders.filter((o) => o.status !== "pending");

  return (
    <main className="min-h-dvh bg-background pb-20">
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <h1 className="flex items-center gap-2 font-serif text-xl text-foreground">
            <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
            HYFRY Admin
          </h1>
          <div className="flex items-center gap-2">
            <nav className="flex rounded-full border border-border bg-card p-1">
              <TabBtn active={tab === "orders"} onClick={() => setTab("orders")} icon={<ClipboardList className="h-3.5 w-3.5" />}>
                Orders
                {pending.length > 0 && (
                  <span className="rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">
                    {pending.length}
                  </span>
                )}
              </TabBtn>
              <TabBtn active={tab === "history"} onClick={() => setTab("history")} icon={<History className="h-3.5 w-3.5" />}>
                History
              </TabBtn>
              <TabBtn active={tab === "menu"} onClick={() => setTab("menu")} icon={<UtensilsCrossed className="h-3.5 w-3.5" />}>
                Menu
              </TabBtn>
              <TabBtn active={tab === "settings"} onClick={() => setTab("settings")} icon={<Settings className="h-3.5 w-3.5" />}>
                Settings
              </TabBtn>
            </nav>
            <button
              onClick={tab === "history" ? loadHistory : loadOrders}
              aria-label="Refresh"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground hover:border-primary hover:text-primary"
            >
              <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
            </button>
            {notifPerm === "default" && (
              <button
                onClick={enableNotifications}
                aria-label="Enable order notifications"
                title="Get notified in Chrome for every new order"
                className="flex h-9 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
              >
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Alerts</span>
              </button>
            )}
            {notifPerm === "granted" && (
              <span
                title="Order notifications are on"
                aria-label="Order notifications are on"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-green-500/40 bg-green-500/10 text-green-600"
              >
                <BellRing className="h-4 w-4" aria-hidden="true" />
              </span>
            )}
            {notifPerm === "denied" && (
              <span
                title="Notifications are blocked in site settings — click the lock icon in the address bar to allow them"
                aria-label="Notifications blocked"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground"
              >
                <BellOff className="h-4 w-4" aria-hidden="true" />
              </span>
            )}
            <button
              onClick={handleLogout}
              aria-label="Log out"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground hover:border-destructive hover:text-destructive"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {tab === "orders" && (
        <OrdersTab pending={pending} active={active} token={token} onChanged={loadOrders} />
      )}
      {tab === "history" && (
        <HistoryTab history={history} onDelete={handleDeleteHistory} />
      )}
      {tab === "menu" && <MenuTab token={token} menu={menu} setMenu={setMenu} />}
      {tab === "settings" && (
        <SettingsTab token={token} settings={shopSettings} setSettings={setShopSettings} />
      )}
    </main>
  );
}

function TabBtn({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
        active ? "bg-primary text-primary-foreground" : "text-foreground"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

// ---------------- Active orders ----------------

function OrdersTab({
  pending,
  active,
  token,
  onChanged,
}: {
  pending: AdminOrder[];
  active: AdminOrder[];
  token: string;
  onChanged: () => void;
}) {
  const [error, setError] = useState<string | null>(null);

  async function act(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    }
  }

  async function handleAccept(order: AdminOrder) {
    setError(null);
    try {
      await adminAcceptOrder(token, order.id);
      const waUrl = buildAdminStatusWhatsAppUrl(order, "confirmed");
      try {
        window.open(waUrl, "_blank");
      } catch {
        // popup fallback
      }
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Accept failed");
    }
  }

  async function handleAdvance(order: AdminOrder, nextStatus: string) {
    setError(null);
    try {
      const advancedTo = (await adminAdvanceStatus(token, order.id)) || nextStatus;
      const waUrl = buildAdminStatusWhatsAppUrl(order, advancedTo);
      try {
        window.open(waUrl, "_blank");
      } catch {
        // popup fallback
      }
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      {error && (
        <p className="rounded-xl bg-destructive/10 px-4 py-2 text-sm text-destructive">{error}</p>
      )}

      <section>
        <h2 className="mb-4 font-serif text-2xl text-foreground">
          Orders received{" "}
          {pending.length > 0 && (
            <span className="ml-1 rounded-full bg-red-600 px-2 py-0.5 align-middle text-xs font-bold text-white">
              {pending.length} new
            </span>
          )}
        </h2>
        {pending.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            No new orders right now.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {pending.map((o) => (
              <OrderCard key={o.id} order={o} accent="pending">
                <div className="flex gap-2">
                  <button
                    onClick={() => handleAccept(o)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-green-600 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" /> Accept
                  </button>
                  <button
                    onClick={() => act(() => adminDeclineOrder(token, o.id))}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-destructive py-2 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10"
                  >
                    <X className="h-4 w-4" aria-hidden="true" /> Decline
                  </button>
                </div>
              </OrderCard>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-4 font-serif text-2xl text-foreground">In progress</h2>
        {active.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Nothing in the kitchen right now.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {active.map((o) => {
              const flow = STATUS_FLOW[o.status];
              return (
                <OrderCard key={o.id} order={o} accent="active">
                  {flow && (
                    <button
                      onClick={() => handleAdvance(o, flow.next)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-full bg-primary py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                    >
                      {flow.label}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </OrderCard>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

// ---------------- History ----------------

function HistoryTab({
  history,
  onDelete,
}: {
  history: AdminOrder[];
  onDelete: (orderId?: string | null) => Promise<void> | void;
}) {
  const revenue = history
    .filter((o) => o.status === "delivered")
    .reduce((s, o) => s + o.total_amount, 0);
  const [deletingAll, setDeletingAll] = useState(false);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-2xl text-foreground">
          Order history{" "}
          <span className="text-sm font-normal text-muted-foreground">(last 7 days)</span>
        </h2>
        <span className="rounded-full bg-primary/10 px-4 py-1.5 text-sm font-semibold text-primary">
          {history.filter((o) => o.status === "delivered").length} completed · ₹{revenue} earned
        </span>
      </div>
      {history.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
          No completed or declined orders in the last 7 days.
        </p>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-end">
            <button
              onClick={async () => {
                if (!confirm("Delete the ENTIRE order history? This cannot be undone.")) return;
                setDeletingAll(true);
                await onDelete(null);
                setDeletingAll(false);
              }}
              disabled={deletingAll}
              className="flex items-center gap-1.5 rounded-full border border-destructive px-4 py-2 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {deletingAll ? "Deleting…" : "Delete all history"}
            </button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {history.map((o) => (
              <OrderCard
                key={o.id}
                order={o}
                accent={o.status === "cancelled" ? "declined" : "done"}
              >
                <p className="text-center text-xs text-muted-foreground">
                  {o.status === "delivered"
                    ? `Delivered · ${new Date(o.status_updated_at).toLocaleString("en-IN")}`
                    : `Declined · ${o.cancelled_at ? new Date(o.cancelled_at).toLocaleString("en-IN") : ""}`}
                </p>
                <button
                  onClick={() => {
                    if (confirm(`Delete order #${o.id.slice(0, 8)} from history?`)) {
                      onDelete(o.id);
                    }
                  }}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full border border-border py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:border-destructive hover:text-destructive"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Delete from history
                </button>
              </OrderCard>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ---------------- Order card ----------------

function OrderCard({
  order,
  children,
  accent,
}: {
  order: AdminOrder;
  children: React.ReactNode;
  accent: "pending" | "active" | "declined" | "done";
}) {
  const border =
    accent === "pending"
      ? "border-red-300"
      : accent === "declined"
        ? "border-border opacity-70"
        : "border-border";

  return (
    <article className={`rounded-2xl border bg-card p-4 shadow-sm ${border}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-muted-foreground">#{order.id.slice(0, 8)}</span>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-primary">
            {order.order_mode}
          </span>
          <span className="text-xs text-muted-foreground">
            {STATUS_LABEL[order.status] ?? order.status}
          </span>
        </div>
      </div>
      <div className="mt-2 text-sm">
        <p className="font-semibold text-foreground">{order.customer_name}</p>
        <p className="text-muted-foreground">
          <a href={`tel:${order.customer_phone}`} className="hover:text-primary">
            {order.customer_phone}
          </a>
        </p>
        {order.address && order.order_mode === "delivery" && (
          <p className="mt-0.5 text-muted-foreground">📍 {order.address}</p>
        )}
        {order.order_mode === "delivery" && order.maps_url && (
          <a
            href={order.maps_url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            <MapPinned className="h-3.5 w-3.5" aria-hidden="true" />
            Open route in Google Maps
            {order.distance_km != null && ` (${order.distance_km.toFixed(1)} km)`}
          </a>
        )}
        {order.delivery_fee > 0 && (
          <p className="mt-0.5 text-xs text-muted-foreground">
            Delivery fee ₹{order.delivery_fee}
            {order.delivery_minutes ? ` · ETA ~${order.delivery_minutes} min` : ""}
          </p>
        )}
      </div>
      <ul className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
        {order.items.map((i) => (
          <li key={i.id} className="flex justify-between text-muted-foreground">
            <span>
              <span className="font-semibold text-foreground">{i.qty}×</span> {i.name}
            </span>
            <span>₹{i.price * i.qty}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
        <span className="text-xs text-muted-foreground">
          {new Date(order.created_at).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
        <span className="font-serif text-xl text-foreground">₹{order.total_amount}</span>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/70 pt-2 text-xs">
        <a
          href={buildAdminStatusWhatsAppUrl(order, order.status)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366]/10 px-3 py-1 font-semibold text-[#128C7E] transition-colors hover:bg-[#25D366]/20"
        >
          <MessageSquare className="h-3.5 w-3.5" /> WhatsApp Customer
        </a>
        <a
          href={`/bill/${order.id}?phone=${encodeURIComponent(order.customer_phone)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted-foreground hover:text-primary underline"
        >
          View Bill
        </a>
      </div>
      <div className="mt-3">{children}</div>
    </article>
  );
}

// ---------------- Menu editor ----------------

type Draft = {
  name: string;
  description: string;
  price: string;
  price_delivery: string;
  image_url: string;
  badge: string;
  veg: boolean;
  available: boolean;
  category: string;
  section: "bestseller" | "menu";
  discount_enabled: boolean;
  discount_pickup_dinein: string;
  discount_delivery: string;
};

function toDraft(m: MenuItem): Draft {
  return {
    name: m.name || "",
    description: m.description || "",
    price: String(m.price ?? 99),
    price_delivery: String(m.price_delivery ?? m.price ?? 99),
    image_url: (m as { image_url?: string }).image_url || m.image || "",
    badge: m.badge ?? "",
    veg: m.veg,
    available: (m as { available?: boolean }).available ?? true,
    category: m.category,
    section: m.badge ? "bestseller" : "menu",
    discount_enabled: Boolean(m.discount_enabled),
    discount_pickup_dinein: String(m.discount_pickup_dinein ?? 0),
    discount_delivery: String(m.discount_delivery ?? 0),
  };
}

const EMPTY_DRAFT: Draft = {
  name: "",
  description: "",
  price: "99",
  price_delivery: "99",
  image_url: "",
  badge: "",
  veg: true,
  available: true,
  category: "Sides",
  section: "menu",
  discount_enabled: false,
  discount_pickup_dinein: "0",
  discount_delivery: "0",
};

function MenuTab({
  token,
  menu,
  setMenu,
}: {
  token: string;
  menu: MenuItem[];
  setMenu: React.Dispatch<React.SetStateAction<MenuItem[]>>;
}) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [savedFlash, setSavedFlash] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newItem, setNewItem] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);
  const [aiBusyFor, setAiBusyFor] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  function draftFor(id: string, m?: MenuItem): Draft {
    if (drafts[id]) return drafts[id];
    const item = m ?? menu.find((entry) => entry.id === id);
    return item ? toDraft(item) : { ...EMPTY_DRAFT };
  }

  function patchDraft(id: string, patch: Partial<Draft>, m?: MenuItem) {
    setDrafts((d) => ({ ...d, [id]: { ...draftFor(id, m), ...patch } }));
  }

  async function handleUpload(id: string, file: File, onDone?: (url: string) => void) {
    setError(null);
    setUploadingFor(id);
    try {
      const url = await uploadMenuImage(token, file);
      if (id === "new") {
        setNewItem((n) => (n ? { ...n, image_url: url } : n));
      } else {
        patchDraft(id, { image_url: url });
        const existing = menu.find((m) => m.id === id);
        if (existing) {
          await adminUpdateItem(token, existing.id, { image_url: url });
          setMenu((prev) =>
            prev.map((item) =>
              item.id === id ? { ...item, image_url: url, image: url } : item
            )
          );
        }
      }
      onDone?.(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploadingFor(null);
    }
  }

  async function handleAiDescription(id: string) {
    setError(null);
    setAiBusyFor(id);
    try {
      const d = id === "new" ? (newItem ?? EMPTY_DRAFT) : draftFor(id);
      const res = await fetch("/api/ai-describe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: d.name, category: d.category }),
      });
      const data = (await res.json()) as { description?: string; error?: string };
      if (data.description) {
        if (id === "new") {
          setNewItem((n) => (n ? { ...n, description: data.description! } : n));
        } else {
          patchDraft(id, { description: data.description });
        }
      } else {
        setError(data.error ?? "AI failed");
      }
    } catch {
      setError("AI description failed");
    } finally {
      setAiBusyFor(null);
    }
  }

  async function save(m: MenuItem) {
    setError(null);
    const d = draftFor(m.id, m);
    try {
      await adminUpdateItem(token, m.id, {
        name: d.name,
        category: d.category,
        description: d.description,
        price: parseInt(d.price, 10) || 0,
        price_delivery: parseInt(d.price_delivery, 10) || 0,
        image_url: d.image_url,
        badge: d.section === "bestseller" ? d.badge.trim() || "Bestseller" : null,
        veg: d.veg,
        available: d.available,
        discountPickupDinein: parseInt(d.discount_pickup_dinein, 10) || 0,
        discountDelivery: parseInt(d.discount_delivery, 10) || 0,
        discountEnabled: d.discount_enabled,
      });
      setSavedFlash(m.id);
      setTimeout(() => setSavedFlash(null), 1500);
      setMenu((prev) =>
        prev.map((item) =>
          item.id === m.id
            ? {
                ...item,
                name: d.name,
                category: d.category as MenuItem["category"],
                description: d.description,
                price: parseInt(d.price, 10) || 0,
                price_delivery: parseInt(d.price_delivery, 10) || 0,
                image_url: d.image_url,
                image: d.image_url || item.image,
                badge: d.section === "bestseller" ? d.badge.trim() || "Bestseller" : undefined,
                veg: d.veg,
                available: d.available,
                discount_pickup_dinein: parseInt(d.discount_pickup_dinein, 10) || 0,
                discount_delivery: parseInt(d.discount_delivery, 10) || 0,
                discount_enabled: d.discount_enabled,
              }
            : item
        )
      );
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[m.id];
        return next;
      });
      refreshMenu();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    }
  }

  async function remove(m: MenuItem) {
    if (!confirm(`Delete "${m.name}" from the menu?`)) return;
    try {
      await adminDeleteItem(token, m.id);
      setMenu((prev) => prev.filter((item) => item.id !== m.id));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[m.id];
        return next;
      });
      refreshMenu();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
    }
  }

  async function saveNewItem() {
    if (!newItem) return;
    setError(null);
    try {
      const slug =
        newItem.name
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || `item-${Date.now()}`;
      const addedItem = {
        id: slug,
        name: newItem.name,
        description: newItem.description,
        price: parseInt(newItem.price, 10) || 0,
        price_delivery: parseInt(newItem.price_delivery, 10) || 0,
        image_url: newItem.image_url || "/menu/waffle-placeholder.svg",
        category: newItem.category,
        badge: newItem.section === "bestseller" ? newItem.badge.trim() || "Bestseller" : null,
        veg: newItem.veg,
        discountPickupDinein: parseInt(newItem.discount_pickup_dinein, 10) || 0,
        discountDelivery: parseInt(newItem.discount_delivery, 10) || 0,
        discountEnabled: newItem.discount_enabled,
      };
      await adminAddItem(token, addedItem);
      setMenu((prev) => [
        ...prev,
        {
          ...addedItem,
          rating: 4.5,
          image: addedItem.image_url,
          badge: addedItem.badge ?? undefined,
          available: true,
          discount_pickup_dinein: addedItem.discountPickupDinein,
          discount_delivery: addedItem.discountDelivery,
          discount_enabled: addedItem.discountEnabled,
        } as MenuItem,
      ]);
      setAdding(false);
      setNewItem(null);
      refreshMenu();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Add failed");
    }
  }

  function refreshMenu() {
    fetch("/api/admin-menu", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.items) && data.items.length > 0) {
          setMenu(data.items);
        }
      })
      .catch(() => {});
  }

  const inputCls =
    "w-full rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-foreground outline-none focus:border-primary";

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {error && (
        <p className="mb-4 rounded-xl bg-destructive/10 px-4 py-2 text-sm text-destructive">{error}</p>
      )}
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-serif text-2xl text-foreground">Menu items</h2>
        <button
          onClick={() => {
            setAdding(true);
            setNewItem(draftFor(`new-${Date.now()}`));
          }}
          className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Add item
        </button>
      </div>

      {adding && newItem && (
        <div className="mb-6 rounded-2xl border border-primary/40 bg-card p-4">
          <h3 className="mb-3 font-serif text-lg text-foreground">New item</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              placeholder="Name"
              value={newItem.name}
              onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
              className={inputCls}
            />
            <select
              value={newItem.category}
              onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
              className={inputCls}
            >
              {EDITABLE_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              {newItem.image_url ? (
                <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-border">
                  <Image
                    src={newItem.image_url}
                    alt="New item preview"
                    fill
                    className="object-cover"
                    unoptimized
                  />
                </div>
              ) : null}
              <input
                readOnly
                placeholder="Upload an image"
                value={newItem.image_url}
                className={`${inputCls} flex-1`}
              />
              <button
                type="button"
                onClick={() => {
                  fileInput.current = null;
                  document.getElementById("new-item-file")?.click();
                }}
                className="flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:border-primary"
              >
                {uploadingFor === "new" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                Upload
              </button>
              <input
                id="new-item-file"
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f)
                    handleUpload("new", f, (url) =>
                      setNewItem((n) => (n ? { ...n, image_url: url } : n))
                    );
                  e.target.value = ""; // allow re-selecting the same file
                }}
              />
            </div>
            <input
              placeholder="Badge label (e.g. Chef's Pick)"
              value={newItem.badge}
              onChange={(e) => setNewItem({ ...newItem, badge: e.target.value })}
              className={inputCls}
            />
            <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Dine-in &amp; Pick-up price ₹
              <input
                type="number"
                value={newItem.price}
                onChange={(e) => setNewItem({ ...newItem, price: e.target.value })}
                className={`${inputCls} mt-1`}
              />
            </label>
            <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Order (delivery) price ₹
              <input
                type="number"
                value={newItem.price_delivery}
                onChange={(e) => setNewItem({ ...newItem, price_delivery: e.target.value })}
                className={`${inputCls} mt-1`}
              />
            </label>
            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Description
                </span>
                <button
                  type="button"
                  onClick={() => handleAiDescription("new")}
                  disabled={aiBusyFor === "new" || !newItem.name}
                  className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline disabled:opacity-50"
                >
                  {aiBusyFor === "new" ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  Write with AI
                </button>
              </div>
              <textarea
                placeholder="Description"
                value={newItem.description}
                onChange={(e) => setNewItem({ ...newItem, description: e.target.value })}
                className={inputCls}
                rows={2}
              />
            </div>
            <div className="flex items-center gap-4 text-sm text-foreground">
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  checked={newItem.section === "menu"}
                  onChange={() => setNewItem({ ...newItem, section: "menu" })}
                />
                Normal menu
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  checked={newItem.section === "bestseller"}
                  onChange={() => setNewItem({ ...newItem, section: "bestseller" })}
                />
                <Crown className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Bestseller
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={newItem.veg}
                onChange={(e) => setNewItem({ ...newItem, veg: e.target.checked })}
              />
              Vegetarian
            </label>
            {/* Discount section */}
            <div className="rounded-xl border border-border bg-muted/40 p-3 sm:col-span-2">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <Percent className="h-4 w-4 text-primary" aria-hidden="true" />
                  Discount
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={newItem.discount_enabled}
                  onClick={() => setNewItem({ ...newItem, discount_enabled: !newItem.discount_enabled })}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    newItem.discount_enabled ? "bg-green-600" : "bg-border"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      newItem.discount_enabled ? "translate-x-[22px]" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>
              {newItem.discount_enabled && (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Pick-up &amp; Dine-in %
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={newItem.discount_pickup_dinein}
                      onChange={(e) =>
                        setNewItem({ ...newItem, discount_pickup_dinein: e.target.value })
                      }
                      className={`${inputCls} mt-1`}
                    />
                  </label>
                  <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Order (delivery) %
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={newItem.discount_delivery}
                      onChange={(e) => setNewItem({ ...newItem, discount_delivery: e.target.value })}
                      className={`${inputCls} mt-1`}
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <button
              onClick={saveNewItem}
              disabled={!newItem.name}
              className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              Create item
            </button>
            <button
              onClick={() => {
                setAdding(false);
                setNewItem(null);
              }}
              className="rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="space-y-4">
        {menu.map((m) => {
          const d = draftFor(m.id, m);
          const dirty = JSON.stringify(d) !== JSON.stringify(toDraft(m));
          return (
            <div key={m.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-col gap-4 sm:flex-row">
                <div className="shrink-0">
                  <Image
                    src={d.image_url || m.image || "/menu/waffle-placeholder.svg"}
                    alt={m.name || "Menu item"}
                    width={72}
                    height={72}
                    className="h-[72px] w-[72px] rounded-xl object-cover"
                    unoptimized
                  />
                  <button
                    type="button"
                    onClick={() => document.getElementById(`file-${m.id}`)?.click()}
                    className="mt-1 flex w-full items-center justify-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-foreground hover:border-primary"
                  >
                    {uploadingFor === m.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Upload className="h-3 w-3" />
                    )}
                    Photo
                  </button>
                  <input
                    id={`file-${m.id}`}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUpload(m.id, f);
                      e.target.value = ""; // allow re-selecting the same file
                    }}
                  />
                </div>
                <div className="grid flex-1 gap-2 sm:grid-cols-2">
                  <input
                    value={d.name}
                    onChange={(e) => patchDraft(m.id, { name: e.target.value })}
                    aria-label="Name"
                    className={`${inputCls} font-semibold`}
                  />
                  <select
                    value={d.category}
                    onChange={(e) => patchDraft(m.id, { category: e.target.value })}
                    aria-label="Category"
                    className={inputCls}
                  >
                    {EDITABLE_CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                  <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Dine-in &amp; Pick-up price ₹
                    <input
                      value={d.price}
                      onChange={(e) => patchDraft(m.id, { price: e.target.value })}
                      aria-label="Dine-in and pickup price"
                      type="number"
                      className={`${inputCls} mt-1`}
                    />
                  </label>
                  <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Order (delivery) price ₹
                    <input
                      value={d.price_delivery}
                      onChange={(e) => patchDraft(m.id, { price_delivery: e.target.value })}
                      aria-label="Delivery price"
                      type="number"
                      className={`${inputCls} mt-1`}
                    />
                  </label>
                  <div className="sm:col-span-2">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Description
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAiDescription(m.id)}
                        disabled={aiBusyFor === m.id}
                        className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline disabled:opacity-50"
                      >
                        {aiBusyFor === m.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Sparkles className="h-3 w-3" />
                        )}
                        Write with AI
                      </button>
                    </div>
                    <textarea
                      value={d.description}
                      onChange={(e) => patchDraft(m.id, { description: e.target.value })}
                      aria-label="Description"
                      rows={2}
                      className={inputCls}
                    />
                  </div>
                  <div className="flex items-center gap-4 text-sm text-foreground">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="radio"
                        checked={d.section === "menu"}
                        onChange={() => patchDraft(m.id, { section: "menu", badge: "" })}
                      />
                      Normal menu
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="radio"
                        checked={d.section === "bestseller"}
                        onChange={() => patchDraft(m.id, { section: "bestseller" })}
                      />
                      <Crown className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      Bestseller
                    </label>
                    {d.section === "bestseller" && (
                      <input
                        value={d.badge}
                        onChange={(e) => patchDraft(m.id, { badge: e.target.value })}
                        placeholder="Badge"
                        aria-label="Badge text"
                        className={`${inputCls} w-28`}
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-4 text-sm text-foreground">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={d.veg}
                        onChange={(e) => patchDraft(m.id, { veg: e.target.checked })}
                      />
                      Veg
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={d.available}
                        onChange={(e) => patchDraft(m.id, { available: e.target.checked })}
                      />
                      Available
                    </label>
                  </div>
                  {/* Discount section */}
                  <div className="rounded-xl border border-border bg-muted/40 p-3 sm:col-span-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                        <Percent className="h-4 w-4 text-primary" aria-hidden="true" />
                        Discount
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={d.discount_enabled}
                        onClick={() => patchDraft(m.id, { discount_enabled: !d.discount_enabled })}
                        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                          d.discount_enabled ? "bg-green-600" : "bg-border"
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                            d.discount_enabled ? "translate-x-[22px]" : "translate-x-0.5"
                          }`}
                        />
                      </button>
                    </div>
                    {d.discount_enabled && (
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Pick-up &amp; Dine-in %
                          <input
                            type="number"
                            min={0}
                            max={90}
                            value={d.discount_pickup_dinein}
                            onChange={(e) =>
                              patchDraft(m.id, { discount_pickup_dinein: e.target.value })
                            }
                            className={`${inputCls} mt-1`}
                          />
                        </label>
                        <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Order (delivery) %
                          <input
                            type="number"
                            min={0}
                            max={90}
                            value={d.discount_delivery}
                            onChange={(e) =>
                              patchDraft(m.id, { discount_delivery: e.target.value })
                            }
                            className={`${inputCls} mt-1`}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-end gap-2">
                <button
                  onClick={() => remove(m)}
                  className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:border-destructive hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
                </button>
                <button
                  onClick={() => save(m)}
                  disabled={!dirty}
                  className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold shadow-sm transition-opacity ${
                    savedFlash === m.id
                      ? "bg-green-600 text-white"
                      : "bg-primary text-primary-foreground hover:opacity-90"
                  } disabled:opacity-40`}
                >
                  {savedFlash === m.id ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" /> Saved
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" aria-hidden="true" /> Save
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------- Shop settings ----------------

function SettingsTab({
  token,
  settings,
  setSettings,
}: {
  token: string;
  settings: ShopSettings | null;
  setSettings: (s: ShopSettings) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [radius, setRadius] = useState<string>("");
  const [closedMsg, setClosedMsg] = useState<string>("");
  const [waPhone, setWaPhone] = useState<string>("");

  const s: ShopSettings = settings ?? {
    isOpen: true,
    deliveryRadiusKm: 6,
    closedMessage: "",
    hero_image_url: null,
    adminWhatsapp: "9885004060",
  };

  // local draft state initialised from server values
  useEffect(() => {
    if (settings) {
      setRadius(String(settings.deliveryRadiusKm));
      setClosedMsg(settings.closedMessage);
      setWaPhone(settings.adminWhatsapp || "9885004060");
    }
  }, [settings]);

  async function persist(patch: Parameters<typeof adminUpdateSettings>[1]) {
    setError(null);
    setSaving(true);
    try {
      await adminUpdateSettings(token, patch);
      const fresh = await adminGetSettings(token);
      setSettings(fresh);
      setFlash(true);
      setTimeout(() => setFlash(false), 1500);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleHeroUpload(file: File) {
    setError(null);
    setUploading(true);
    try {
      const url = await uploadMenuImage(token, file);
      await persist({ hero_image_url: url });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  const inputCls =
    "w-full rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-foreground outline-none focus:border-primary";

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      {error && (
        <p className="rounded-xl bg-destructive/10 px-4 py-2 text-sm text-destructive">{error}</p>
      )}

      {/* Store open / closed */}
      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-serif text-lg text-foreground">
              <Store className="h-4.5 w-4.5 text-primary" aria-hidden="true" />
              Store status
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              When closed, customers see a banner and cannot place orders.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`text-xs font-bold uppercase tracking-wide ${
                s.isOpen ? "text-green-600" : "text-red-600"
              }`}
            >
              {s.isOpen ? "Open" : "Closed"}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={s.isOpen}
              disabled={saving}
              onClick={() => persist({ isOpen: !s.isOpen })}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
                s.isOpen ? "bg-green-600" : "bg-red-500"
              }`}
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  s.isOpen ? "translate-x-[26px]" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>
        {!s.isOpen && (
          <label className="mt-3 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Message shown to customers
            <input
              value={closedMsg}
              onChange={(e) => setClosedMsg(e.target.value)}
              className={`${inputCls} mt-1`}
              placeholder="The cafe is currently closed. Please come back soon!"
            />
          </label>
        )}
        {((!s.isOpen && closedMsg !== s.closedMessage) || flash) && !s.isOpen && (
          <button
            onClick={() => persist({ closedMessage: closedMsg })}
            disabled={saving}
            className="mt-2 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            {flash ? "Saved ✓" : "Save message"}
          </button>
        )}
      </section>

      {/* Delivery radius */}
      <section className="rounded-2xl border border-border bg-card p-4">
        <h3 className="flex items-center gap-2 font-serif text-lg text-foreground">
          <MapPinned className="h-4.5 w-4.5 text-primary" aria-hidden="true" />
          Order radius limit
        </h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Customers farther than this (in km) are told they&apos;re too far to order. Applies to
          all order modes.
        </p>
        <div className="mt-3 flex items-end gap-2">
          <label className="flex-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Radius (km)
            <input
              type="number"
              min={1}
              max={50}
              value={radius}
              onChange={(e) => setRadius(e.target.value)}
              className={`${inputCls} mt-1`}
            />
          </label>
          <button
            onClick={() => persist({ deliveryRadiusKm: parseFloat(radius) || 6 })}
            disabled={saving || !radius}
            className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </section>

      {/* Admin WhatsApp Number */}
      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-serif text-lg text-foreground">
              <MessageSquare className="h-4.5 w-4.5 text-[#25D366]" aria-hidden="true" />
              Admin WhatsApp Number
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Customer checkout order confirmations, bill contacts, and website WhatsApp links will use this number. Update anytime.
            </p>
          </div>
        </div>
        <div className="mt-3 space-y-2">
          <label className="block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            WhatsApp Number
            <input
              type="tel"
              value={waPhone}
              onChange={(e) => setWaPhone(e.target.value)}
              placeholder="+91 98850 04060 or 9885004060"
              className={`${inputCls} mt-1`}
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Preview:</span>
              <a
                href={getWhatsAppUrl(waPhone)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-[#25D366]/10 px-2.5 py-1 font-mono text-xs font-semibold text-[#128C7E] hover:underline"
              >
                <MessageSquare className="h-3 w-3" />
                {formatPhoneDisplay(waPhone)}
              </a>
            </div>
            <button
              onClick={() => persist({ adminWhatsapp: waPhone.trim() })}
              disabled={saving || !waPhone.trim()}
              className="rounded-full bg-[#25D366] px-5 py-2 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {flash ? "Saved ✓" : "Save WhatsApp"}
            </button>
          </div>
        </div>
      </section>

      {/* Welcome hero image */}
      <section className="rounded-2xl border border-border bg-card p-4">
        <h3 className="flex items-center gap-2 font-serif text-lg text-foreground">
          <Sparkles className="h-4.5 w-4.5 text-primary" aria-hidden="true" />
          Welcome screen image
        </h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Shown on the customer&apos;s start page. Leave unset to use the HYFRY logo.
        </p>
        <div className="mt-3 flex items-center gap-4">
          {s.hero_image_url ? (
            <Image
              src={s.hero_image_url}
              alt="Welcome image"
              width={72}
              height={72}
              unoptimized
              className="h-[72px] w-[72px] rounded-xl object-cover"
            />
          ) : (
            <div className="flex h-[72px] w-[72px] items-center justify-center rounded-xl border border-dashed border-border text-[10px] text-muted-foreground">
              Logo
            </div>
          )}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => document.getElementById("hero-file")?.click()}
              disabled={uploading}
              className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:border-primary disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              Upload image
            </button>
            {s.hero_image_url && (
              <button
                type="button"
                onClick={() => persist({ hero_image_url: null })}
                disabled={saving}
                className="text-left text-xs font-semibold text-muted-foreground hover:text-destructive"
              >
                Reset to logo
              </button>
            )}
            <input
              id="hero-file"
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleHeroUpload(f);
                e.target.value = ""; // allow re-selecting the same file
              }}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
