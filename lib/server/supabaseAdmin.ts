import "@/lib/server/dnsFix";
import { createClient } from "@supabase/supabase-js";
import type { ShopSettings } from "@/lib/shop";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const UPLOAD_BUCKET = "menu-images";

/** Server-side Supabase client (anon credentials; RPCs enforce admin via tokens). */
export const serverSupabase =
  supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

/**
 * Check whether an admin session token is valid (delegates to is_admin RPC).
 * networkError=true means Supabase itself was unreachable — the token could
 * not be verified either way. Callers can use this to allow limited local
 * fallbacks instead of hard-failing when the platform is down.
 */
export async function adminValidateToken(
  token: string
): Promise<{ ok: boolean; networkError: boolean }> {
  if (!serverSupabase) return { ok: false, networkError: true };
  try {
    const { data, error } = await serverSupabase.rpc("is_admin", { p_token: token });
    if (error) return { ok: false, networkError: true };
    return { ok: data === true, networkError: false };
  } catch {
    return { ok: false, networkError: true };
  }
}

/** Upload a menu image from the server side. Returns its public URL. */
export async function uploadMenuImage(
  bucket: string,
  file: File,
  adminToken: string
): Promise<string> {
  if (!serverSupabase) throw new Error("Supabase is not configured");
  const ext = file.name.split(".").pop()?.toLowerCase() || "png";
  const path = `items/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await serverSupabase.storage.from(bucket).upload(path, file, {
    contentType: file.type,
    // Storage RLS authorizes uploads via this header — it MUST be forwarded.
    headers: { "x-admin-token": adminToken },
  });
  if (error) throw new Error(error.message);

  const { data } = serverSupabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

/** Read shop settings; falls back to defaults when the table/row is missing. */
export async function getShopSettings(): Promise<ShopSettings> {
  const fallback: ShopSettings = {
    isOpen: true,
    deliveryRadiusKm: 6,
    closedMessage: "The cafe is currently closed. Please come back soon!",
    hero_image_url: null,
    adminWhatsapp: "9885004060",
  };
  if (!serverSupabase) return fallback;

  let adminWa = fallback.adminWhatsapp;
  try {
    const { data: files } = await serverSupabase.storage
      .from("menu-images")
      .list("config", {
        sortBy: { column: "name", order: "desc" },
        limit: 10,
      });
    const latest =
      files?.find((f) => f.name.startsWith("settings-") && f.name.endsWith(".json")) ||
      files?.find((f) => f.name === "settings.json");

    if (latest) {
      const { data: pubData } = serverSupabase.storage
        .from("menu-images")
        .getPublicUrl(`config/${latest.name}`);
      if (pubData?.publicUrl) {
        const res = await fetch(pubData.publicUrl, { cache: "no-store" }).catch(() => null);
        if (res && res.ok) {
          const json = await res.json().catch(() => null);
          if (json && typeof json.adminWhatsapp === "string" && json.adminWhatsapp.trim()) {
            adminWa = json.adminWhatsapp.trim();
          }
        }
      }
    }
  } catch {
    // non-fatal fallback
  }

  try {
    const { data, error } = await serverSupabase
      .from("shop_config")
      .select("is_open, delivery_radius_km, closed_message, hero_image_url")
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) return { ...fallback, adminWhatsapp: adminWa };

    return {
      isOpen: data.is_open ?? true,
      deliveryRadiusKm: data.delivery_radius_km ?? 6,
      closedMessage: data.closed_message ?? fallback.closedMessage,
      hero_image_url: data.hero_image_url ?? null,
      adminWhatsapp: adminWa,
    };
  } catch {
    return { ...fallback, adminWhatsapp: adminWa };
  }
}

/** Persist shop settings (called from admin RPC wrappers or admin API). */
export async function updateShopSettings(patch: Partial<ShopSettings>): Promise<void> {
  if (!serverSupabase) throw new Error("Supabase is not configured");

  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.isOpen !== undefined) update.is_open = patch.isOpen;
  if (patch.deliveryRadiusKm !== undefined) update.delivery_radius_km = patch.deliveryRadiusKm;
  if (patch.closedMessage !== undefined) update.closed_message = patch.closedMessage;
  if (patch.hero_image_url !== undefined) update.hero_image_url = patch.hero_image_url;

  const { error } = await serverSupabase.from("shop_config").update(update).eq("id", 1);
  if (error) throw new Error(error.message);
}

/** Server-side update of shop settings, including admin WhatsApp number and DB config. */
export async function serverAdminUpdateSettings(
  token: string,
  patch: {
    isOpen?: boolean;
    deliveryRadiusKm?: number;
    closedMessage?: string;
    hero_image_url?: string | null;
    adminWhatsapp?: string;
  }
): Promise<ShopSettings> {
  if (!serverSupabase) throw new Error("Supabase is not configured");

  if (patch.adminWhatsapp !== undefined) {
    const cleanWa = patch.adminWhatsapp.trim();
    const payload = JSON.stringify({ adminWhatsapp: cleanWa, updatedAt: Date.now() });
    const blob = new Blob([payload], { type: "application/json" });
    const filename = `config/settings-${Date.now()}.json`;
    const { error: uploadErr } = await serverSupabase.storage
      .from("menu-images")
      .upload(filename, blob, {
        contentType: "application/json",
        headers: { "x-admin-token": token },
      });
    if (uploadErr) {
      console.warn("Storage settings upload warning:", uploadErr.message);
    }
  }

  const hasDbPatch =
    patch.isOpen !== undefined ||
    patch.deliveryRadiusKm !== undefined ||
    patch.closedMessage !== undefined ||
    patch.hero_image_url !== undefined;

  if (hasDbPatch) {
    const { error: rpcErr } = await serverSupabase.rpc("admin_update_settings", {
      p_token: token,
      p_is_open: patch.isOpen ?? null,
      p_radius_km: patch.deliveryRadiusKm ?? null,
      p_closed_message: patch.closedMessage ?? null,
      p_hero_image_url: patch.hero_image_url ?? null,
    });
    if (rpcErr) throw new Error(rpcErr.message);
  }

  return await getShopSettings();
}

/** Server-side update of a menu item with explicit discount args to prevent function overload ambiguity. */
export async function serverAdminUpdateItem(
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
  if (!serverSupabase) throw new Error("Supabase is not configured");
  const { error } = await serverSupabase.rpc("admin_update_item", {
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

  if (patch.category) {
    const { data: current } = await serverSupabase
      .from("menu_items")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (current && current.category !== patch.category) {
      const { error: delErr } = await serverSupabase.rpc("admin_delete_item", {
        p_token: token,
        p_id: id,
      });
      if (delErr) throw new Error(delErr.message);

      const { error: addErr } = await serverSupabase.rpc("admin_add_item", {
        p_token: token,
        p_id: id,
        p_name: current.name,
        p_description: current.description,
        p_price: current.price,
        p_price_delivery: current.price_delivery,
        p_image_url: current.image_url || current.image,
        p_category: patch.category,
        p_badge: current.badge,
        p_veg: current.veg,
        p_discount_pickup_dinein: current.discount_pickup_dinein ?? 0,
        p_discount_delivery: current.discount_delivery ?? 0,
        p_discount_enabled: current.discount_enabled ?? false,
      });
      if (addErr) throw new Error(addErr.message);

      if (current.available === false) {
        await serverSupabase.rpc("admin_update_item", {
          p_token: token,
          p_id: id,
          p_available: false,
          p_discount_pickup_dinein: current.discount_pickup_dinein ?? 0,
          p_discount_delivery: current.discount_delivery ?? 0,
          p_discount_enabled: current.discount_enabled ?? false,
        });
      }
    }
  }
}

/** Server-side addition of a menu item. */
export async function serverAdminAddItem(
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
  if (!serverSupabase) throw new Error("Supabase is not configured");
  const { error } = await serverSupabase.rpc("admin_add_item", {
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

/** Server-side deletion of a menu item. */
export async function serverAdminDeleteItem(token: string, id: string): Promise<void> {
  if (!serverSupabase) throw new Error("Supabase is not configured");
  const { error } = await serverSupabase.rpc("admin_delete_item", { p_token: token, p_id: id });
  if (error) throw new Error(error.message);
}
