import { SHOP, formatPhoneDisplay } from "@/lib/delivery";
import { MODE_META, type Mode } from "@/lib/modes";

export type BillData = {
  orderId: string;
  createdAt: string;
  customerName: string;
  phone: string;
  mode: Mode;
  address?: string | null;
  distanceKm?: number | null;
  items: { name: string; price: number; qty: number }[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  etaMinutes?: number | null;
  status?: string;
  contactPhone?: string | null;
};

export function buildBillHtml(b: BillData): string {
  const displayPhone = formatPhoneDisplay(b.contactPhone);
  const rows = b.items
    .map(
      (i) => `
      <tr>
        <td class="l">${i.qty} × ${esc(i.name)}</td>
        <td class="r">₹${i.price * i.qty}</td>
      </tr>`
    )
    .join("");

  const modeLabel = MODE_META[b.mode]?.label ?? b.mode;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>HYFRY Bill #${b.orderId.slice(0, 8)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Georgia, 'Times New Roman', serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #2b343d; }
  .head { text-align: center; border-bottom: 2px solid #b85e31; padding-bottom: 12px; }
  .brand { font-size: 26px; color: #b85e31; letter-spacing: 2px; }
  .sub { font-size: 11px; text-transform: uppercase; letter-spacing: 3px; color: #5e6a77; }
  .contact { font-size: 12px; color: #5e6a77; margin-top: 6px; }
  .meta { margin: 16px 0; font-size: 13px; line-height: 1.7; }
  .meta b { color: #2b343d; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  td { padding: 7px 0; border-bottom: 1px dashed #d8d0c3; }
  .l { text-align: left; } .r { text-align: right; }
  .totals td { border-bottom: none; }
  .grand { font-size: 17px; font-weight: bold; color: #b85e31; }
  .foot { margin-top: 20px; text-align: center; font-size: 12px; color: #5e6a77; }
  .free { color: #16803c; font-weight: bold; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>
  <div class="head">
    <div class="brand">HYFRY</div>
    <div class="sub">Snacks &amp; More</div>
    <div class="contact">${esc(SHOP.address)}<br>Phone: ${displayPhone}</div>
  </div>
  <div class="meta">
    <div><b>Bill No:</b> #${b.orderId.slice(0, 8)} &nbsp;·&nbsp; <b>Date:</b> ${new Date(b.createdAt).toLocaleString("en-IN")}</div>
    <div><b>Customer:</b> ${esc(b.customerName)} · ${esc(b.phone)}</div>
    <div><b>Type:</b> ${esc(modeLabel)}${b.etaMinutes ? ` · ETA ~${b.etaMinutes} min` : ""}</div>
    ${b.address && b.mode === "delivery" ? `<div><b>Address:</b> ${esc(b.address)}</div>` : ""}
    ${b.distanceKm != null ? `<div><b>Distance:</b> ${b.distanceKm.toFixed(1)} km from store</div>` : ""}
  </div>
  <table>
    ${rows}
    <tr class="totals"><td class="l">Subtotal</td><td class="r">₹${b.subtotal}</td></tr>
    <tr class="totals">
      <td class="l">Delivery ${b.distanceKm != null ? `(${b.distanceKm.toFixed(1)} km)` : ""}</td>
      <td class="r ${b.deliveryFee === 0 ? "free" : ""}">${b.deliveryFee === 0 ? "FREE" : `₹${b.deliveryFee}`}</td>
    </tr>
    <tr class="totals grand"><td class="l">Total</td><td class="r">₹${b.total}</td></tr>
  </table>
  <div class="foot">
    Thank you for ordering with HYFRY! ❤<br>
    Questions? Call ${displayPhone} or WhatsApp us anytime.
  </div>
</body>
</html>`;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Trigger a download of the bill in a new tab + a .html file download. */
export function downloadBill(b: BillData): void {
  const html = buildBillHtml(b);
  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `hyfry-bill-${b.orderId.slice(0, 8)}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
