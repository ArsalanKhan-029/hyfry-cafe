/** Delivery fee/ETA rules — mirrors the server logic in place_order() for live previews. */

export const SHOP = {
  lat: 17.35768,
  lng: 78.4200013,
  address: "ZN Enclave, Plot 25, Naidu Colony, Upperpally, Hyderabad, Telangana 500048",
  mapsUrl: "https://maps.app.goo.gl/Yv2gt6fUkw8KSJsy8",
  phoneDisplay: "+91 98850 04060",
  phoneTel: "+919885004060",
  whatsapp: "https://wa.me/919885004060",
  instagram: "https://www.instagram.com/hyfrycafe?stkn=MWU2dWs4Z2xxOHB4YQ==",
};

/** Clean a phone number to only digits, ensuring country code (defaults to 91 for 10-digit numbers). */
export function cleanWhatsAppDigits(input?: string | null): string {
  if (!input) return "919885004060";
  const digits = input.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  if (digits.length > 5) return digits;
  return "919885004060";
}

/** Formats a phone number for clean human-readable UI display (e.g. +91 98850 04060). */
export function formatPhoneDisplay(input?: string | null): string {
  if (!input) return SHOP.phoneDisplay;
  const digits = cleanWhatsAppDigits(input);
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return `+${digits}`;
}

/** Generate a wa.me URL for the specified phone number and optional message. */
export function getWhatsAppUrl(input?: string | null, message?: string): string {
  const clean = cleanWhatsAppDigits(input);
  return `https://wa.me/${clean}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

/** Generate a tel: URL for the specified phone number. */
export function getTelUrl(input?: string | null): string {
  const clean = cleanWhatsAppDigits(input);
  return `tel:+${clean}`;
}

/** Great-circle distance between two points, in km. */
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.asin(Math.sqrt(a));
}

export type DeliveryEstimate = {
  distanceKm: number;
  fee: number;
  minutes: number;
  freeDelivery: boolean;
  freeDeliveryReason: string | null;
  extraKmForFree: number;
};

/**
 * Fee/ETA for a distance + subtotal. Rules:
 *  - <=2km: free, 30 min
 *  - 2-3km: 49, 45 min; free if subtotal >= 300
 *  - >3km: 49 + 25 per extra km (beyond 3), 45 + 15 min per extra km;
 *          free threshold grows 100 per extra km (300 + 100*n)
 */
export function estimateDelivery(distanceKm: number, subtotal: number): DeliveryEstimate {
  let fee = 0;
  let minutes = 30;
  let freeDelivery = false;
  let freeDeliveryReason: string | null = null;
  let extraKmForFree = 0;

  if (distanceKm <= 2) {
    fee = 0;
    minutes = 30;
    freeDelivery = true;
    freeDeliveryReason = "Free delivery within 2 km";
  } else if (distanceKm <= 3) {
    minutes = 45;
    if (subtotal >= 300) {
      fee = 0;
      freeDelivery = true;
      freeDeliveryReason = "Free delivery on orders ₹300+";
    } else {
      fee = 49;
      extraKmForFree = Math.ceil((300 - subtotal) / 10) * 10;
    }
  } else {
    const extra = Math.ceil(distanceKm) - 3;
    minutes = 45 + extra * 15;
    const threshold = 300 + extra * 100;
    if (subtotal >= threshold) {
      fee = 0;
      freeDelivery = true;
      freeDeliveryReason = `Free delivery on orders ₹${threshold}+`;
    } else {
      fee = 49 + extra * 25;
      extraKmForFree = Math.ceil((threshold - subtotal) / 10) * 10;
    }
  }

  return { distanceKm, fee, minutes, freeDelivery, freeDeliveryReason, extraKmForFree };
}
