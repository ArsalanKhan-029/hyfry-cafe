export type Mode = "pickup" | "delivery" | "dinein";

export const MODES: Mode[] = ["pickup", "delivery", "dinein"];

export const MODE_META: Record<
  Mode,
  { label: string; tagline: string; icon: string; eta: string }
> = {
  pickup: {
    label: "Pick-up",
    tagline: "Skip the queue — grab & go",
    icon: "🛍️",
    eta: "Ready in 15–20 min",
  },
  delivery: {
    label: "Order",
    tagline: "Hot & fresh to your doorstep",
    icon: "🛵",
    eta: "Delivered in 25–30 min",
  },
  dinein: {
    label: "Dine-in",
    tagline: "Served fresh at your table",
    icon: "🍽️",
    eta: "Served in 15–20 min",
  },
};

export function isMode(v: unknown): v is Mode {
  return v === "pickup" || v === "delivery" || v === "dinein";
}

/** Price of an item under the given mode. Delivery uses price_delivery; others use dine-in price. */
export function modePrice(
  item: { price: number; price_delivery?: number | null },
  mode: Mode
): number {
  return mode === "delivery" ? (item.price_delivery ?? item.price) : item.price;
}
