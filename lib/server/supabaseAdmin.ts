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
  };
  if (!serverSupabase) return fallback;

  try {
    const { data, error } = await serverSupabase
      .from("shop_config")
      .select("is_open, delivery_radius_km, closed_message, hero_image_url")
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) return fallback;

    return {
      isOpen: data.is_open ?? true,
      deliveryRadiusKm: data.delivery_radius_km ?? 6,
      closedMessage: data.closed_message ?? fallback.closedMessage,
      hero_image_url: data.hero_image_url ?? null,
    };
  } catch {
    return fallback;
  }
}

/** Persist shop settings (called from admin RPC wrappers). */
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
