import dns from "node:dns";

// Certain Indian ISPs (Airtel, Jio) poison DNS resolution for *.supabase.co to 123.176.40.67,
// causing TLS connection resets (ECONNRESET / fetch failed).
// This hook ensures Node.js uses the real Cloudflare anycast IPs for this project.
const TARGET_HOST = "hznzlkinlyxyyefxlhvf.supabase.co";
const CLOUDFLARE_IPS = ["104.18.38.10", "172.64.149.246"];

if (typeof window === "undefined" && typeof dns?.lookup === "function") {
  const originalLookup = dns.lookup;
  // @ts-expect-error patching node:dns lookup
  dns.lookup = (hostname: string, options: any, callback: any) => {
    if (typeof options === "function") {
      callback = options;
      options = {};
    }
    if (hostname === TARGET_HOST) {
      if (options && options.all) {
        return callback(null, CLOUDFLARE_IPS.map((ip) => ({ address: ip, family: 4 })));
      }
      return callback(null, CLOUDFLARE_IPS[0], 4);
    }
    return originalLookup(hostname, options, callback);
  };
}
