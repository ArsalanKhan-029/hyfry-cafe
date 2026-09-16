import { createClient } from "@supabase/supabase-js";
import { MENU_ITEMS, type MenuItem } from "@/lib/menu";
import type { ShopSettings } from "@/lib/shop";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabase =
  supabaseUrl && supabaseKey
    ? createClient(supabaseUrl, supabaseKey)
    : null;

export type DbMenuItem = MenuItem;

/** Fetch the menu from Supabase, falling back to the bundled data on any failure. */
export async function fetchMenu(): Promise<{ items: DbMenuItem[]; source: "supabase" | "local" }> {
  if (!supabase) return { items: MENU_ITEMS, source: "local" };

  const { data, error } = await supabase
    .from("menu_items")
    .select(
      "id, name, description, price, price_delivery, rating, category, image, image_url, badge, veg, available, discount_pickup_dinein, discount_delivery, discount_enabled"
    )
    .eq("available", true)
    .order("sort_order");

  if (error || !data || data.length === 0) {
    console.warn("Menu fetch failed, using local data:", error?.message);
    return { items: MENU_ITEMS, source: "local" };
  }

  return { items: data as DbMenuItem[], source: "supabase" };
}

/** Fetch ALL menu items (including unavailable) — for the admin editor. */
export async function fetchMenuForAdmin(): Promise<{ items: DbMenuItem[]; source: "supabase" | "local" }> {
  if (!supabase) return { items: MENU_ITEMS, source: "local" };

  const { data, error } = await supabase
    .from("menu_items")
    .select(
      "id, name, description, price, price_delivery, rating, category, image, image_url, badge, veg, available, discount_pickup_dinein, discount_delivery, discount_enabled"
    )
    .order("sort_order");

  if (error || !data || data.length === 0) {
    console.warn("Admin menu fetch failed, using local data:", error?.message);
    return { items: MENU_ITEMS, source: "local" };
  }

  return { items: data as DbMenuItem[], source: "supabase" };
}

export type OrderMode = "pickup" | "delivery" | "dinein";

export type PlaceOrderArgs = {
  customerName: string;
  phone: string;
  address: string;
  items: { id: string; qty: number }[];
  mode: OrderMode;
  lat?: number | null;
  lng?: number | null;
};

/** Place an order via the `place_order` RPC (server prices + fee engine). */
export async function placeOrder(opts: PlaceOrderArgs): Promise<{ id: string }> {
  if (!supabase) throw new Error("Supabase is not configured");

  const { data, error } = await supabase.rpc("place_order", {
    p_customer_name: opts.customerName,
    p_phone: opts.phone,
    p_address: opts.address,
    p_items: opts.items,
    p_mode: opts.mode,
    p_lat: opts.lat ?? null,
    p_lng: opts.lng ?? null,
  });

  if (error) throw new Error(error.message);
  return { id: data as string };
}

export type TrackedOrder = {
  id: string;
  status: string;
  order_mode: string;
  total_amount: number;
  delivery_fee: number;
  delivery_minutes: number | null;
  distance_km: number | null;
  items: { id: string; name: string; price: number; qty: number }[];
  created_at: string;
  customer_name?: string;
};

/** Link this browser/device with a phone number for tracking. */
export async function linkDevice(phone: string, deviceId: string): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured");
  const { error } = await supabase.rpc("link_device", {
    p_phone: phone,
    p_device_id: deviceId,
  });
  if (error) throw new Error(error.message);
}

/** Look up active orders for a phone number. */
export async function getOrdersByPhone(phone: string): Promise<TrackedOrder[]> {
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase.rpc("get_orders_by_phone", {
    p_phone: phone,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as TrackedOrder[];
}

// ---------------- Admin ----------------

export type AdminOrder = TrackedOrder & {
  customer_name: string;
  customer_phone: string;
  address: string;
  device_id: string | null;
  status_updated_at: string;
  maps_url: string | null;
  cancelled_at: string | null;
};

export async function adminLogin(username: string, password: string): Promise<string> {
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase.rpc("admin_login", {
    p_username: username,
    p_password: password,
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Invalid username or password");
  return data as string;
}

export async function adminLogout(token: string): Promise<void> {
  if (!supabase) return;
  await supabase.rpc("admin_logout", { p_token: token });
}

export async function adminGetOrders(token: string): Promise<AdminOrder[]> {
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase.rpc("admin_get_orders", { p_token: token });
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminOrder[];
}

export async function adminGetHistory(token: string): Promise<AdminOrder[]> {
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase.rpc("admin_get_history", { p_token: token });
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminOrder[];
}

export async function adminAcceptOrder(token: string, orderId: string): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured");
  const { error } = await supabase.rpc("admin_accept_order", {
    p_token: token,
    p_order_id: orderId,
  });
  if (error) throw new Error(error.message);
}

export async function adminDeclineOrder(token: string, orderId: string): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured");
  const { error } = await supabase.rpc("admin_decline_order", {
    p_token: token,
    p_order_id: orderId,
  });
  if (error) throw new Error(error.message);
}

export type OrderStatus = "confirmed" | "preparing" | "out_for_delivery" | "delivered";

export async function adminAdvanceStatus(token: string, orderId: string): Promise<string> {
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase.rpc("admin_advance_status", {
    p_token: token,
    p_order_id: orderId,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function adminUpdateItem(
  token: string,
  id: string,
  patch: {
    name?: string;
    description?: string;
    price?: number;
    price_delivery?: number;
    image_url?: string;
    badge?: string | null;
    veg?: boolean;
    available?: boolean;
    category?: string;
    discountPickupDinein?: number | null;
    discountDelivery?: number | null;
    discountEnabled?: boolean | null;
  }
): Promise<void> {
  if (typeof window !== "undefined") {
    const res = await fetch("/api/admin-menu", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-admin-token": token,
      },
      body: JSON.stringify({ id, patch }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Failed to update item");
    return;
  }

  if (!supabase) throw new Error("Supabase is not configured");
  const { error } = await supabase.rpc("admin_update_item", {
    p_token: token,
    p_id: id,
    p_name: patch.name ?? null,
    p_description: patch.description ?? null,
    p_price: patch.price ?? null,
    p_price_delivery: patch.price_delivery ?? null,
    p_image_url: patch.image_url ?? null,
    p_badge: patch.badge ?? null,
    p_veg: patch.veg ?? null,
    p_available: patch.available ?? null,
    p_discount_pickup_dinein: patch.discountPickupDinein ?? 0,
    p_discount_delivery: patch.discountDelivery ?? 0,
    p_discount_enabled: patch.discountEnabled ?? false,
  });
  if (error) throw new Error(error.message);
}

export async function adminAddItem(
  token: string,
  item: {
    id: string;
    name: string;
    description: string;
    price: number;
    price_delivery: number;
    image_url: string;
    category: string;
    badge?: string | null;
    veg: boolean;
    discountPickupDinein?: number | null;
    discountDelivery?: number | null;
    discountEnabled?: boolean | null;
  }
): Promise<void> {
  if (typeof window !== "undefined") {
    const res = await fetch("/api/admin-menu", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-token": token,
      },
      body: JSON.stringify(item),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Failed to add item");
    return;
  }

  if (!supabase) throw new Error("Supabase is not configured");
  const { error } = await supabase.rpc("admin_add_item", {
    p_token: token,
    p_id: item.id,
    p_name: item.name,
    p_description: item.description,
    p_price: item.price,
    p_price_delivery: item.price_delivery,
    p_image_url: item.image_url,
    p_category: item.category,
    p_badge: item.badge ?? null,
    p_veg: item.veg,
    p_discount_pickup_dinein: item.discountPickupDinein ?? 0,
    p_discount_delivery: item.discountDelivery ?? 0,
    p_discount_enabled: item.discountEnabled ?? false,
  });
  if (error) throw new Error(error.message);
}

export async function adminDeleteItem(token: string, id: string): Promise<void> {
  if (typeof window !== "undefined") {
    const res = await fetch(`/api/admin-menu?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { "x-admin-token": token },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Failed to delete item");
    return;
  }

  if (!supabase) throw new Error("Supabase is not configured");
  const { error } = await supabase.rpc("admin_delete_item", { p_token: token, p_id: id });
  if (error) throw new Error(error.message);
}

/**
 * Delete order history (completed/cancelled orders only).
 * Pass an orderId to delete one entry, or null to clear the whole history.
 * Returns the number of orders deleted.
 */
export async function adminDeleteHistory(
  token: string,
  orderId?: string | null
): Promise<number> {
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase.rpc("admin_delete_history", {
    p_token: token,
    p_order_id: orderId ?? null,
  });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}

/**
 * Upload a menu image (admin only). Tries, in order:
 *  1. direct browser → Supabase Storage (x-admin-token authorizes via RLS)
 *  2. server-side route (Supabase storage, or local disk when unreachable)
 * Throws a readable error if every path fails.
 */
export async function uploadMenuImage(
  adminToken: string,
  file: File
): Promise<string> {
  const errors: string[] = [];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Compress in the browser first: phone photos are 2–5 MB, and large bodies
  // are exactly what flaky networks drop. A ~1600px JPEG is 10–20× smaller.
  let uploadable: File = file;
  try {
    uploadable = await compressImage(file);
  } catch {
    /* keep original if compression unsupported */
  }

  try {
    return await uploadImageViaServer(adminToken, uploadable);
  } catch (e) {
    errors.push(`server: ${e instanceof Error ? e.message : "failed"}`);
  }

  if (url && key) {
    try {
      return await uploadImageDirect(url, key, adminToken, uploadable);
    } catch (e) {
      errors.push(`direct: ${e instanceof Error ? e.message : "failed"}`);
    }
  }

  throw new Error(`Upload failed (${errors.join(" · ")})`);
}

/**
 * Downscale + re-encode an image to max 1600px on the long edge as JPEG q0.82.
 * Falls back to the original file for unsupported types (or canvas failure).
 */
async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  if (typeof document === "undefined") return file;

  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;

  const maxEdge = 1600;
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  if (scale === 1 && file.size < 400_000) {
    bitmap.close();
    return file; // already small enough
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file;
  }
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/jpeg", 0.82)
  );
  if (!blob || blob.size >= file.size) return file; // no win, keep original

  const base = file.name.replace(/\.[^.]+$/, "") || "image";
  return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
}

async function uploadImageDirect(
  baseUrl: string,
  anonKey: string,
  adminToken: string,
  file: File
): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    // New path each attempt so a rejected object name can't collide.
    const ext = file.name.split(".").pop()?.toLowerCase() || "png";
    const path = `items/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    try {
      const res = await fetch(`${baseUrl}/storage/v1/object/menu-images/${path}`, {
        method: "POST",
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          "x-admin-token": adminToken,
          "x-upsert": "false",
          "Content-Type": file.type || "application/octet-stream",
        },
        body: file,
        signal: AbortSignal.timeout(45000),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        let msg = `Upload failed (${res.status})`;
        try {
          const j = JSON.parse(detail) as { message?: string; error?: string };
          msg = j.message || j.error || msg;
        } catch {
          /* keep default */
        }
        throw new Error(msg);
      }
      return `${baseUrl}/storage/v1/object/public/menu-images/${path}`;
    } catch (e) {
      lastError = e;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("failed");
}

async function uploadImageViaServer(
  adminToken: string,
  file: File
): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/admin-upload", {
    method: "POST",
    headers: { "x-admin-token": adminToken },
    body: fd,
    signal: AbortSignal.timeout(30000),
  });
  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || "Upload failed");
  }
  return data.url;
}

// ---------------- Shop settings ----------------

/** Public shop settings for customers (no auth needed). */
export async function getPublicSettings(): Promise<ShopSettings> {
  const fallback: ShopSettings = {
    isOpen: true,
    deliveryRadiusKm: 6,
    closedMessage: "The cafe is currently closed. Please come back soon!",
    hero_image_url: null,
    adminWhatsapp: "9885004060",
  };

  if (typeof window !== "undefined") {
    try {
      const res = await fetch("/api/admin-settings", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.settings) return data.settings;
      }
    } catch {
      // fallback below
    }
  }

  if (!supabase) return fallback;
  try {
    let adminWa = fallback.adminWhatsapp;
    try {
      const { data: files } = await supabase.storage
        .from("menu-images")
        .list("config", {
          sortBy: { column: "name", order: "desc" },
          limit: 10,
        });
      const latest =
        files?.find((f) => f.name.startsWith("settings-") && f.name.endsWith(".json")) ||
        files?.find((f) => f.name === "settings.json");

      if (latest) {
        const { data: pubData } = supabase.storage
          .from("menu-images")
          .getPublicUrl(`config/${latest.name}`);
        if (pubData?.publicUrl) {
          const sRes = await fetch(pubData.publicUrl, { cache: "no-store" }).catch(() => null);
          if (sRes && sRes.ok) {
            const json = await sRes.json().catch(() => null);
            if (json?.adminWhatsapp) adminWa = json.adminWhatsapp;
          }
        }
      }
    } catch {
      // non-fatal
    }

    const { data, error } = await supabase.rpc("get_public_settings");
    if (error || !data) return { ...fallback, adminWhatsapp: adminWa };
    const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown>;
    return {
      isOpen: Boolean(row.is_open ?? true),
      deliveryRadiusKm: Number(row.delivery_radius_km ?? 6),
      closedMessage: String(row.closed_message ?? fallback.closedMessage),
      hero_image_url: row.hero_image_url ? String(row.hero_image_url) : null,
      adminWhatsapp: adminWa,
    };
  } catch {
    return fallback;
  }
}

export async function adminGetSettings(token: string): Promise<ShopSettings> {
  if (typeof window !== "undefined") {
    const res = await fetch("/api/admin-settings", {
      headers: { "x-admin-token": token },
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      if (data.settings) return data.settings;
    }
  }

  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase.rpc("admin_get_settings", { p_token: token });
  if (error) throw new Error(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;
  return {
    isOpen: Boolean(row?.is_open ?? true),
    deliveryRadiusKm: Number(row?.delivery_radius_km ?? 6),
    closedMessage: String(row?.closed_message ?? "The cafe is currently closed. Please come back soon!"),
    hero_image_url: row?.hero_image_url ? String(row.hero_image_url) : null,
    adminWhatsapp: "9885004060",
  };
}

export async function adminUpdateSettings(
  token: string,
  patch: {
    isOpen?: boolean;
    deliveryRadiusKm?: number;
    closedMessage?: string;
    hero_image_url?: string | null;
    adminWhatsapp?: string;
  }
): Promise<void> {
  if (typeof window !== "undefined") {
    const res = await fetch("/api/admin-settings", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-admin-token": token,
      },
      body: JSON.stringify({ patch }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Failed to update settings");
    return;
  }

  if (!supabase) throw new Error("Supabase is not configured");
  const { error } = await supabase.rpc("admin_update_settings", {
    p_token: token,
    p_is_open: patch.isOpen ?? null,
    p_radius_km: patch.deliveryRadiusKm ?? null,
    p_closed_message: patch.closedMessage ?? null,
    p_hero_image_url: patch.hero_image_url ?? null,
  });
  if (error) throw new Error(error.message);
}
