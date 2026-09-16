"use client";

import { useEffect, useState } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { Download, Printer, ArrowLeft, ShoppingBag, Calendar, Clock, User, Phone } from "lucide-react";
import { getOrdersByPhone, getPublicSettings, type TrackedOrder } from "@/lib/supabase";
import { downloadBill, type BillData } from "@/lib/bill";
import { SHOP, formatPhoneDisplay } from "@/lib/delivery";
import { MODE_META } from "@/lib/modes";

export default function BillPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();

  const id = Array.isArray(params?.id) ? params.id[0] : (params?.id as string);
  const initialPhone = searchParams.get("phone") || "";

  const [phone, setPhone] = useState(initialPhone);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [adminWa, setAdminWa] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(initialPhone));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getPublicSettings()
      .then((s) => {
        if (s?.adminWhatsapp) setAdminWa(s.adminWhatsapp);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (initialPhone) {
      fetchOrder(initialPhone);
    }
  }, [id, initialPhone]);

  async function fetchOrder(phoneToSearch: string) {
    const cleanPhone = phoneToSearch.trim();
    if (cleanPhone.length < 8) {
      setError("Please enter a valid phone number");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const orders = await getOrdersByPhone(cleanPhone);
      const match = orders.find((o) => o.id === id || o.id.startsWith(id));
      if (match) {
        setOrder(match);
      } else {
        setError("Order not found for this phone number. Please check the order ID or number.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load order");
    } finally {
      setLoading(false);
    }
  }

  function handleDownload() {
    if (!order) return;
    const subtotal = order.items.reduce((s, i) => s + i.price * i.qty, 0);
    const billData: BillData = {
      orderId: order.id,
      createdAt: order.created_at,
      customerName: order.customer_name || "Valued Customer",
      phone: phone || "",
      mode: order.order_mode as "pickup" | "delivery" | "dinein",
      distanceKm: order.distance_km,
      items: order.items,
      subtotal,
      deliveryFee: order.delivery_fee,
      total: order.total_amount,
      etaMinutes: order.delivery_minutes,
      status: order.status,
      contactPhone: adminWa,
    };
    downloadBill(billData);
  }

  const subtotal = order ? order.items.reduce((s, i) => s + i.price * i.qty, 0) : 0;
  const modeLabel = order ? (MODE_META[order.order_mode as keyof typeof MODE_META]?.label ?? order.order_mode) : "";
  const displayPhone = formatPhoneDisplay(adminWa);

  return (
    <main className="min-h-dvh bg-muted/20 py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-xl">
        {/* Navigation bar */}
        <div className="mb-6 flex items-center justify-between print:hidden">
          <button
            onClick={() => router.push("/")}
            className="flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground shadow-sm transition-colors hover:border-primary hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Cafe
          </button>
          {order && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => window.print()}
                className="flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground shadow-sm hover:border-primary hover:text-primary"
              >
                <Printer className="h-4 w-4" /> Print
              </button>
              <button
                onClick={handleDownload}
                className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90"
              >
                <Download className="h-4 w-4" /> Download
              </button>
            </div>
          )}
        </div>

        {/* If order not found or phone needed */}
        {!order && !loading && (
          <div className="rounded-3xl border border-border bg-card p-6 shadow-sm text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
              <ShoppingBag className="h-7 w-7" />
            </div>
            <h2 className="font-serif text-2xl text-foreground">Find Your Bill</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Order ID: <span className="font-mono font-semibold text-foreground">#{id?.slice(0, 8)}</span>
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Please enter the phone number you used while placing this order to view your official bill.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchOrder(phone);
              }}
              className="mt-6 space-y-3"
            >
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Enter 10-digit phone number"
                className="w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary"
                required
              />
              {error && <p className="text-xs text-destructive">{error}</p>}
              <button
                type="submit"
                className="w-full rounded-full bg-primary py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90"
              >
                View Bill
              </button>
            </form>
          </div>
        )}

        {/* Loading state */}
        {loading && (
          <div className="rounded-3xl border border-border bg-card p-12 text-center text-muted-foreground">
            <p className="animate-pulse text-sm">Retrieving your bill…</p>
          </div>
        )}

        {/* Verified Order Bill Card */}
        {order && (
          <div className="rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-sm">
            {/* Header */}
            <div className="border-b-2 border-primary/20 pb-6 text-center">
              <h1 className="font-serif text-3xl tracking-wide text-primary">HYFRY</h1>
              <p className="text-xs uppercase tracking-widest text-muted-foreground">Snacks &amp; More</p>
              <p className="mt-2 text-xs text-muted-foreground">
                {SHOP.address} · Phone: {displayPhone}
              </p>
            </div>

            {/* Bill Details */}
            <div className="grid grid-cols-2 gap-4 py-5 text-xs text-muted-foreground border-b border-border">
              <div>
                <p className="font-semibold text-foreground">Bill No: #{order.id.slice(0, 8)}</p>
                <p className="mt-1 flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  {new Date(order.created_at).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
                <p className="mt-0.5 flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {new Date(order.created_at).toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-foreground flex items-center justify-end gap-1">
                  <User className="h-3 w-3" /> {order.customer_name || "Customer"}
                </p>
                <p className="mt-1 flex items-center justify-end gap-1">
                  <Phone className="h-3 w-3" /> {phone || "Verified"}
                </p>
                <p className="mt-1 inline-block rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">
                  {modeLabel}
                </p>
              </div>
            </div>

            {/* Items Table */}
            <div className="py-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2">Item</th>
                    <th className="py-2 text-center">Qty</th>
                    <th className="py-2 text-right">Price</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {order.items.map((item) => (
                    <tr key={item.id} className="text-foreground">
                      <td className="py-2.5 font-medium">{item.name}</td>
                      <td className="py-2.5 text-center text-muted-foreground">{item.qty}</td>
                      <td className="py-2.5 text-right text-muted-foreground">₹{item.price}</td>
                      <td className="py-2.5 text-right font-semibold">₹{item.price * item.qty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Calculations & Totals */}
            <div className="border-t border-border pt-4 space-y-1.5 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span>₹{subtotal}</span>
              </div>
              {order.order_mode === "delivery" && (
                <div className="flex justify-between text-muted-foreground">
                  <span>
                    Delivery {order.distance_km != null && `(${order.distance_km.toFixed(1)} km)`}
                  </span>
                  <span className={order.delivery_fee === 0 ? "font-semibold text-green-600" : ""}>
                    {order.delivery_fee === 0 ? "FREE" : `₹${order.delivery_fee}`}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-base font-bold text-foreground">
                <span>Total Paid / Payable</span>
                <span className="font-serif text-xl text-primary">₹{order.total_amount}</span>
              </div>
            </div>

            {/* Footer Notice */}
            <div className="mt-8 border-t border-dashed border-border pt-4 text-center text-xs text-muted-foreground">
              <p className="font-semibold text-foreground">Thank you for ordering with HYFRY! ❤</p>
              <p className="mt-1">For any queries, please call {displayPhone} or message us on WhatsApp.</p>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
