/** Get-or-create a stable per-device id, persisted in a long-lived cookie. */
export function getDeviceId(): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(/(?:^|;\s*)hyfry_device=([^;]+)/);
  if (match) return decodeURIComponent(match[1]);

  const id =
    crypto.randomUUID?.() ??
    `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  // ~1 year expiry
  document.cookie = `hyfry_device=${encodeURIComponent(id)}; path=/; max-age=31536000; samesite=lax`;
  return id;
}

/** Read a cookie value by name. */
export function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/** Set a cookie. */
export function setCookie(name: string, value: string, maxAgeDays = 365): void {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeDays * 86400}; samesite=lax`;
}

/** Delete a cookie. */
export function deleteCookie(name: string): void {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; path=/; max-age=0; samesite=lax`;
}
