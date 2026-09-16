"use client";

import { useState } from "react";
import {
  X,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  Clock,
  ChefHat,
  Bike,
  PartyPopper,
  XCircle,
  RotateCcw,
  Search,
  Download,
  MessageSquare,
  ExternalLink,
} from "lucide-react";
import Image from "next/image";
import { useStore } from "@/components/StoreContext";
import {
  placeOrder,
  getOrdersByPhone,
  type TrackedOrder,
} from "@/lib/supabase";
import { MODE_META } from "@/lib/modes";
import { discountedPrice } from "@/lib/menu";
import { isRemoteImage } from "@/components/MenuItemCard";
import DeliveryLocationPicker, { type PickedLocation } from "@/components/DeliveryLocationPicker";
import type { DeliveryEstimate } from "@/lib/delivery";
import { downloadBill } from "@/lib/bill";

type Step = "cart" | "checkout" | "success" | "track";

const STATUS_META: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  pending: { label: "Waiting for confirmation", icon: <Clock className="h-5 w-5" />, color: "text-amber-600" },
  confirmed: { label: "Order accepted", icon: <CheckCircle2 className="h-5 w-5" />, color: "text-green-600" },
  preparing: { label: "Being prepared", icon: <ChefHat className="h-5 w-5" />, color: "text-orange-600" },
  out_for_delivery: { label: "On the way", icon: <Bike className="h-5 w-5" />, color: "text-blue-600" },
  ready: { label: "Ready for you", icon: <PartyPopper className="h-5 w-5" />, color: "text-green-600" },
  delivered: { label: "Delivered", icon: <PartyPopper className="h-5 w-5" />, color: "text-green-600" },
  cancelled: { label: "Order declined", icon: <XCircle className="h-5 w-5" />, color: "text-red-600" },
};

export default function CartDrawer() {
  const {
    lines,
    totalCount,
    totalPrice,
    isCartOpen: isOpen,
    closeCart,
    add,
    remove,
    clear,
    emptyCart,
    mode,
    identityPhone,
    setIdentityPhone,
    refreshTracked,
    menuItems,
    settings,
  } = useStore();

  const [step, setStep] = useState<Step>("cart");
  const [lastOrder, setLastOrder] = useState<TrackedOrder | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState(identityPhone ?? "");
  const [address, setAddress] = useState({ apartment: "", landmark: "" });
  const [location, setLocation] = useState<PickedLocation | null>(null);
  const [estimate, setEstimate] = useState<DeliveryEstimate | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trackPhone, setTrackPhone] = useState(identityPhone ?? "");
  const [trackResults, setTrackResults] = useState<TrackedOrder[] | null>(null);
  const [tracking, setTracking] = useState(false);

  const deliveryFee = mode === "delivery" ? (estimate?.fee ?? 0) : 0;
  const grandTotal = totalPrice + deliveryFee;

  function resetFlow() {
    setStep("cart");
    setOrderId(null);
    setLastOrder(null);
    setWhatsappUrl(null);
    setError(null);
    setTrackResults(null);
    setLocation(null);
    setEstimate(null);
    setAddress({ apartment: "", landmark: "" });
  }

  function handleClose() {
    closeCart();
    setTimeout(resetFlow, 300);
  }

  async function handlePlaceOrder() {
    if (!mode) return;
    setError(null);

    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    const cleanPhone = phone.trim().replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      setError("Please enter a valid 10-digit phone number.");
      return;
    }
    if (!location) {
      setError("Please share your location to place an order.");
      return;
    }
    if (mode === "delivery" && !estimate) {
      setError(`You are outside our delivery radius of ${settings.deliveryRadiusKm || 6} km.`);
      return;
    }
    const fullAddress =
      [address.apartment.trim(), address.landmark.trim()].filter(Boolean).join(", Landmark: ") ||
      "";
    if (mode === "delivery" && fullAddress.length < 5) {
      setError("Please enter your apartment/house and landmark.");
      return;
    }

    setSubmitting(true);
    try {
      const { id } = await placeOrder({
        customerName: name.trim(),
        phone: phone.trim(),
        address: fullAddress,
        items: lines.map((l) => ({ id: l.item.id, qty: l.qty })),
        mode,
        lat: location?.lat ?? null,
        lng: location?.lng ?? null,
      });
      setOrderId(id);
      setIdentityPhone(phone.trim());
      setLastOrder({
        id,
        status: "pending",
        order_mode: mode,
        total_amount: grandTotal,
        delivery_fee: deliveryFee,
        delivery_minutes: estimate?.minutes ?? null,
        distance_km: estimate?.distanceKm ?? null,
        items: lines.map((l) => ({
          id: l.item.id,
          name: l.item.name,
          price: discountedPrice(l.item, mode),
          qty: l.qty,
        })),
        created_at: new Date().toISOString(),
        customer_name: name.trim(),
      });

      // Construct WhatsApp draft message for cafe confirmation
      const itemsSummary = lines
        .map((l) => `${l.qty}x ${l.item.name}`)
        .join(", ");
      const userLocationStr = location?.lat && location?.lng
        ? `https://maps.google.com/?q=${location.lat},${location.lng}`
        : "At Store";
      const landmarksStr = mode === "delivery"
        ? [address.apartment.trim(), address.landmark.trim()].filter(Boolean).join(", Landmark: ")
        : mode === "dinein"
          ? "Dine-in at Cafe"
          : "Pick-up from Cafe counter";
      const origin = typeof window !== "undefined" ? window.location.origin : "https://hyfrycafe.vercel.app";
      const billUrl = `${origin}/bill/${id}?phone=${encodeURIComponent(phone.trim())}`;

      const waMessage = `Hey am ${name.trim()}
i ordered ${itemsSummary} (Total: ₹${grandTotal})
from ${userLocationStr}
landmarks ${landmarksStr}
and i confirm my order is genuine and i want to proceed with this order
My Bill: ${billUrl}
NOTE - READ THIS MSG AND SEND IT`;

      const targetWaUrl = `https://wa.me/919885004060?text=${encodeURIComponent(waMessage)}`;
      setWhatsappUrl(targetWaUrl);

      // Attempt automatic redirect to WhatsApp
      try {
        window.open(targetWaUrl, "_blank");
      } catch {
        // Handled in UI if popup blocked
      }

      emptyCart();
      setStep("success");
      refreshTracked();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTrack(phoneArg?: string) {
    const p = (phoneArg ?? trackPhone).trim();
    if (p.length < 8) {
      setError("Enter a valid phone number");
      return;
    }
    setTracking(true);
    setError(null);
    try {
      const results = await getOrdersByPhone(p);
      setIdentityPhone(p);
      setTrackResults(results);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lookup failed");
    } finally {
      setTracking(false);
    }
  }

  function handleStartOver(order: TrackedOrder) {
    emptyCart();
    for (const line of order.items) {
      const item = menuItems.find((m) => m.id === line.id);
      if (item) {
        for (let i = 0; i < line.qty; i++) add(item);
      }
    }
    resetFlow();
  }

  function handleDownloadBill() {
    if (!lastOrder) return;
    const subtotal = lastOrder.items.reduce((s, i) => s + i.price * i.qty, 0);
    downloadBill({
      orderId: lastOrder.id,
      createdAt: lastOrder.created_at,
      customerName: lastOrder.customer_name ?? name,
      phone: phone.trim() || identityPhone || "",
      mode: lastOrder.order_mode as "pickup" | "delivery" | "dinein",
      address: [address.apartment, address.landmark].filter(Boolean).join(", ") || null,
      distanceKm: lastOrder.distance_km,
      items: lastOrder.items,
      subtotal,
      deliveryFee: lastOrder.delivery_fee,
      total: lastOrder.total_amount,
      etaMinutes: lastOrder.delivery_minutes,
    });
  }

  const inputClass =
    "w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/30";

  return (
    <>
      <div
        aria-hidden="true"
        onClick={handleClose}
        className={`fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm transition-opacity duration-300 ${
          isOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <aside
        role="dialog"
        aria-label="Your cart"
        aria-modal="true"
        className={`fixed right-0 top-0 z-50 flex h-dvh w-full max-w-md flex-col bg-background shadow-2xl transition-transform duration-300 ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="flex items-center gap-2 font-serif text-2xl text-foreground">
            <ShoppingBag className="h-5 w-5 text-primary" aria-hidden="true" />
            {step === "checkout"
              ? "Checkout"
              : step === "track"
                ? "Orders · 24h history"
                : "Your Order"}
          </h2>
          <button
            onClick={handleClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border text-foreground transition-colors hover:border-primary hover:text-primary"
            aria-label="Close cart"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {step === "success" ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <CheckCircle2 className="h-16 w-16 text-green-600" aria-hidden="true" />
            <p className="font-serif text-2xl text-foreground">Order placed!</p>
            <p className="max-w-xs text-sm text-muted-foreground">
              Order <span className="font-mono text-xs">#{orderId?.slice(0, 8)}</span> received.
              {lastOrder?.delivery_minutes && mode === "delivery" && (
                <> Arriving in ~{lastOrder.delivery_minutes} minutes.</>
              )}
            </p>
            <div className="mt-3 flex w-full max-w-xs flex-col gap-2.5">
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
                >
                  <MessageSquare className="h-4 w-4" /> Send on WhatsApp
                </a>
              )}
              <button
                onClick={handleDownloadBill}
                className="flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download bill
              </button>
              {orderId && (
                <a
                  href={`/bill/${orderId}?phone=${encodeURIComponent(phone.trim())}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-full border border-border px-5 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> View Bill Online
                </a>
              )}
              <button
                onClick={handleClose}
                className="rounded-full border border-border px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
              >
                Done
              </button>
            </div>
          </div>
        ) : step === "track" ? (
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
            <div className="flex gap-2">
              <input
                value={trackPhone}
                onChange={(e) => setTrackPhone(e.target.value)}
                placeholder="Your phone number"
                aria-label="Phone number for tracking"
                type="tel"
                className={inputClass}
              />
              <button
                onClick={() => handleTrack()}
                disabled={tracking || trackPhone.trim().length < 8}
                className="shrink-0 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            {trackResults && trackResults.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No orders found for this number in the last 24 hours.
              </p>
            )}
            {trackResults?.map((o) => {
              const meta = STATUS_META[o.status] ?? STATUS_META.pending;
              return (
                <div key={o.id} className="rounded-2xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-muted-foreground">
                      #{o.id.slice(0, 8)}
                    </span>
                    <span className={`flex items-center gap-1.5 text-sm font-semibold ${meta.color}`}>
                      {meta.icon}
                      {meta.label}
                    </span>
                  </div>
                  <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                    {o.items.map((i) => (
                      <li key={i.id} className="flex justify-between">
                        <span>
                          {i.qty} × {i.name}
                        </span>
                        <span>₹{i.price * i.qty}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                    <span className="text-xs text-muted-foreground">
                      {MODE_META[o.order_mode as keyof typeof MODE_META]?.label ?? o.order_mode}
                      {o.delivery_fee > 0 && ` · incl ₹${o.delivery_fee} delivery`}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-serif text-lg text-foreground">₹{o.total_amount}</span>
                      <button
                        onClick={() => handleStartOver(o)}
                        className="flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Start over
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
              <ShoppingBag className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
            </div>
            <p className="font-serif text-xl text-foreground">
              {identityPhone ? "Welcome back!" : "Your cart is empty"}
            </p>
            <p className="max-w-xs text-sm text-muted-foreground">
              {identityPhone
                ? `Ordered before with ${identityPhone}? Track your active orders anytime.`
                : "Add some delicious snacks from the menu to get started."}
            </p>
            {identityPhone && (
              <button
                onClick={() => {
                  setTrackPhone(identityPhone);
                  setStep("track");
                  handleTrack(identityPhone ?? undefined);
                }}
                className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
              >
                Track my order
              </button>
            )}
            {!identityPhone && (
              <div className="w-full max-w-xs rounded-2xl border border-border bg-card p-3 text-center">
                <p className="text-sm font-semibold text-foreground">Did you order before?</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  See your orders from the last 24 hours.
                </p>
                <button
                  onClick={() => {
                    setTrackPhone("");
                    setTrackResults(null);
                    setStep("track");
                  }}
                  className="mt-2 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
                >
                  Yes, find my orders
                </button>
              </div>
            )}
            <button
              onClick={handleClose}
              className="rounded-full border border-border px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
            >
              Browse Menu
            </button>
          </div>
        ) : (
          <>
            <ul className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {lines.map(({ item, qty }) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3"
                >
                  <Image
                    src={item.image_url || item.image}
                    alt={item.name}
                    width={64}
                    height={64}
                    unoptimized={isRemoteImage(item.image_url || item.image)}
                    className="h-16 w-16 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-serif text-base text-foreground">{item.name}</p>
                    <p className="text-sm text-muted-foreground">
                      ₹{discountedPrice(item, mode ?? "dinein")}
                      {(() => {
                        const base = mode === "delivery" ? (item.price_delivery ?? item.price) : item.price;
                        const disc = discountedPrice(item, mode ?? "dinein");
                        return disc < base ? (
                          <span className="ml-1 text-green-600">· discounted</span>
                        ) : null;
                      })()}
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <button
                        onClick={() => remove(item.id)}
                        className="flex h-6 w-6 items-center justify-center rounded-full border border-border text-foreground hover:border-primary hover:text-primary"
                        aria-label={`Remove one ${item.name}`}
                      >
                        <Minus className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <span className="w-5 text-center text-sm font-semibold">{qty}</span>
                      <button
                        onClick={() => add(item)}
                        className="flex h-6 w-6 items-center justify-center rounded-full border border-border text-foreground hover:border-primary hover:text-primary"
                        aria-label={`Add one ${item.name}`}
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        onClick={() => clear(item.id)}
                        className="ml-auto flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground hover:text-destructive"
                        aria-label={`Delete ${item.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <span className="font-serif text-lg text-foreground">
                    ₹{discountedPrice(item, mode ?? "dinein") * qty}
                  </span>
                </li>
              ))}
            </ul>
            <div className="border-t border-border px-5 py-4">
              <div className="mb-3 space-y-1 text-sm">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>
                    {totalCount} item{totalCount === 1 ? "" : "s"} ·{" "}
                    {mode ? MODE_META[mode].label : ""}
                  </span>
                  <span>₹{totalPrice}</span>
                </div>
                {mode === "delivery" && estimate && (
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>Delivery ({estimate.distanceKm.toFixed(1)} km)</span>
                    <span className={estimate.fee === 0 ? "font-semibold text-green-600" : ""}>
                      {estimate.fee === 0 ? "FREE" : `₹${estimate.fee}`}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">Total</span>
                  <span className="font-serif text-xl text-foreground">₹{grandTotal}</span>
                </div>
              </div>
              {step === "cart" ? (
                <div className="space-y-2">
                  <button
                    onClick={() => setStep("checkout")}
                    disabled={!mode}
                    className="w-full rounded-full bg-primary py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {mode ? `Checkout · ${MODE_META[mode].label}` : "Select a mode first"}
                  </button>
                  <button
                    onClick={() => {
                      setTrackPhone(identityPhone ?? "");
                      setTrackResults(null);
                      setStep("track");
                      if (identityPhone) handleTrack(identityPhone ?? undefined);
                    }}
                    className="w-full rounded-full border border-border py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
                  >
                    Did you order before? View your orders (24h)
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    aria-label="Your name"
                    className={inputClass}
                  />
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Phone number"
                    aria-label="Phone number"
                    className={inputClass}
                  />
                  {mode !== null && (
                    <DeliveryLocationPicker
                      address={address}
                      onAddressChange={setAddress}
                      subtotal={totalPrice}
                      onLocationResolved={setLocation}
                      onEstimate={setEstimate}
                      required={mode === "delivery"}
                    />
                  )}
                  {error && (
                    <p className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
                      {error}
                    </p>
                  )}
                  {(() => {
                    const fullAddr = [address.apartment.trim(), address.landmark.trim()].filter(Boolean).join(" ");
                    const isLocationOk = location !== null;
                    const isRadiusOk = mode !== "delivery" || estimate !== null;
                    const isAddressOk = mode !== "delivery" || fullAddr.length >= 5;
                    const isDetailsOk = name.trim().length > 0 && phone.trim().replace(/\D/g, "").length >= 10;
                    const canPlaceOrder = isLocationOk && isRadiusOk && isAddressOk && isDetailsOk && !submitting;

                    let lockHint = "";
                    if (!isLocationOk) {
                      lockHint = "📍 Please share your location to unlock Place Order";
                    } else if (!isRadiusOk) {
                      lockHint = `⚠️ You are outside the ${settings.deliveryRadiusKm || 6} km delivery radius`;
                    } else if (!isDetailsOk) {
                      lockHint = "Please enter your name and 10-digit mobile number";
                    } else if (!isAddressOk) {
                      lockHint = "Please enter your apartment/house & landmark";
                    }

                    return (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <button
                            onClick={() => setStep("cart")}
                            className="rounded-full border border-border px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:text-primary"
                          >
                            Back
                          </button>
                          <button
                            onClick={handlePlaceOrder}
                            disabled={!canPlaceOrder}
                            className="flex-1 rounded-full bg-primary py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            {submitting
                              ? "Placing order…"
                              : `Place Order · ₹${grandTotal}`}
                          </button>
                        </div>
                        {!canPlaceOrder && lockHint && (
                          <p className="text-center text-xs font-medium text-muted-foreground">
                            {lockHint}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          </>
        )}
      </aside>
    </>
  );
}
