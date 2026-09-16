"use client";

import { useCallback, useEffect, useState } from "react";
import { MapPin, Navigation, Loader2, AlertTriangle, Lock } from "lucide-react";
import { estimateDelivery, haversineKm, SHOP, type DeliveryEstimate } from "@/lib/delivery";
import { useStore } from "@/components/StoreContext";

export type PickedLocation = {
  lat: number;
  lng: number;
  accuracy?: number;
};

type PermState = "unknown" | "granted" | "prompt" | "denied" | "insecure";

export default function DeliveryLocationPicker({
  address,
  onAddressChange,
  subtotal,
  onLocationResolved,
  onEstimate,
  required = true,
}: {
  address: { apartment: string; landmark: string };
  onAddressChange: (a: { apartment: string; landmark: string }) => void;
  subtotal: number;
  onLocationResolved: (loc: PickedLocation | null) => void;
  onEstimate: (est: DeliveryEstimate | null) => void;
  /** Delivery mode requires address fields; pickup/dine-in only need location. */
  required?: boolean;
}) {
  const { settings } = useStore();
  const [loc, setLoc] = useState<PickedLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [tooFar, setTooFar] = useState<number | null>(null);
  const [est, setEst] = useState<DeliveryEstimate | null>(null);
  const [perm, setPerm] = useState<PermState>("unknown");

  const radiusKm = settings.deliveryRadiusKm || 6;

  function evaluate(picked: PickedLocation, sub: number) {
    const d = haversineKm(SHOP.lat, SHOP.lng, picked.lat, picked.lng);
    if (d > radiusKm) {
      setTooFar(d);
      setEst(null);
      onEstimate(null);
      onLocationResolved(null);
      return;
    }
    setTooFar(null);
    const e = estimateDelivery(d, sub);
    setEst(e);
    onEstimate(e);
    onLocationResolved(picked);
  }

  const fetchPosition = useCallback(() => {
    setLocError(null);
    setTooFar(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const picked = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        setLoc(picked);
        evaluate(picked, subtotal);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          // Chrome denies silently when permission was blocked before —
          // switch to the unblock instructions instead of a dead end.
          setPerm("denied");
        } else {
          setLocError("Couldn't get your location. Please try again.");
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal, radiusKm]);

  // Work out the permission situation before the first click.
  useEffect(() => {
    if (typeof window === "undefined") return;
    // Geolocation only works on https or localhost — on plain http (e.g. a
    // LAN IP like 192.168.x.x) Chrome blocks it without ever prompting.
    if (!window.isSecureContext) {
      setPerm("insecure");
      return;
    }
    if (!("geolocation" in navigator)) return;
    if (!navigator.permissions?.query) return;
    navigator.permissions
      .query({ name: "geolocation" as PermissionName })
      .then((status) => {
        setPerm(status.state as PermState);
        status.onchange = () => setPerm(status.state as PermState);
      })
      .catch(() => {
        /* unsupported — fall back to click-to-ask */
      });
  }, []);

  // If the user has already allowed the site, fetch silently — no extra click.
  useEffect(() => {
    if (perm === "granted" && !loc && !locating) {
      fetchPosition();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perm]);

  // Keep the distance preview fresh as prices change.
  useEffect(() => {
    if (!loc) return;
    evaluate(loc, subtotal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal, radiusKm]);

  function resolve() {
    if (perm === "denied" || perm === "insecure") return;
    fetchPosition();
  }

  async function recheckPermission() {
    try {
      const status = await navigator.permissions.query({
        name: "geolocation" as PermissionName,
      });
      setPerm(status.state as PermState);
      if (status.state !== "denied") fetchPosition();
    } catch {
      fetchPosition();
    }
  }

  const inputCls =
    "w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/30";

  return (
    <div className="space-y-3">
      {/* insecure context: Chrome blocks geolocation on plain http */}
      {perm === "insecure" && !loc ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-center">
          <Lock className="mx-auto h-6 w-6 text-amber-600" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-amber-800">
            Location needs a secure connection
          </p>
          <p className="mt-1 text-xs text-amber-700">
            You opened this site over <b>http://</b> — Chrome only allows location on{" "}
            <b>https://</b> or <b>localhost</b>. Open the site via{" "}
            <b>localhost:3000</b> on this computer, or set up HTTPS to use it on your
            phone.
          </p>
        </div>
      ) : perm === "denied" && !loc ? (
        <div className="rounded-2xl border border-red-300 bg-red-50 p-4 text-center">
          <Lock className="mx-auto h-6 w-6 text-red-600" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-red-700">
            Location is blocked for this site
          </p>
          <p className="mt-1 text-xs text-red-600">
            Chrome doesn&apos;t ask again after a block. To fix it:
          </p>
          <ol className="mx-auto mt-2 max-w-xs list-decimal space-y-0.5 px-5 text-left text-xs text-red-600">
            <li>
              Click the <b>🔒 / tune icon</b> at the left of the address bar
            </li>
            <li>
              Open <b>Location</b> (or Site settings) and set it to <b>Allow</b>
            </li>
            <li>Tap the button below</li>
          </ol>
          <button
            type="button"
            onClick={recheckPermission}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
          >
            <Navigation className="h-4 w-4" aria-hidden="true" />
            I&apos;ve allowed it — try again
          </button>
        </div>
      ) : !loc ? (
        <div className="rounded-2xl border border-primary/40 bg-primary/5 p-4 text-center">
          <MapPin className="mx-auto h-6 w-6 text-primary" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-foreground">
            Share your location to continue
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            We need your location to confirm you&apos;re ordering from nearby. It&apos;s only
            used to process your order.
          </p>
          <button
            type="button"
            onClick={resolve}
            disabled={locating}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {locating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Getting location…
              </>
            ) : (
              <>
                <Navigation className="h-4 w-4" aria-hidden="true" />
                Use my current location
              </>
            )}
          </button>
          {locError && (
            <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-destructive/10 px-3 py-2 text-left text-xs text-destructive">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {locError}
            </p>
          )}
        </div>
      ) : tooFar !== null ? (
        <div className="rounded-2xl border border-red-300 bg-red-50 p-4 text-center">
          <AlertTriangle className="mx-auto h-6 w-6 text-red-600" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-red-700">
            You&apos;re too far from our cafe to order 😢
          </p>
          <p className="mt-1 text-xs text-red-600">
            You&apos;re about {tooFar.toFixed(1)} km away, but we only serve within{" "}
            {radiusKm} km of the cafe.
          </p>
          <button
            type="button"
            onClick={() => {
              setLoc(null);
              setTooFar(null);
              onLocationResolved(null);
              onEstimate(null);
            }}
            className="mt-3 rounded-full border border-red-300 px-4 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
          >
            Check again
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-green-500/40 bg-green-500/5 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-green-700">
              <Navigation className="h-4 w-4" aria-hidden="true" />
              Location captured
            </p>
            <button
              type="button"
              onClick={() => {
                setLoc(null);
                onLocationResolved(null);
                setEst(null);
                onEstimate(null);
              }}
              className="text-xs font-semibold text-muted-underline text-muted-foreground hover:text-primary"
            >
              Change
            </button>
          </div>
          {est && required && (
            <div className="mt-2 space-y-1 text-xs text-muted-foreground">
              <p>
                📍 {est.distanceKm.toFixed(1)} km away
                {est.minutes ? ` · ETA ~${est.minutes} min` : ""}
              </p>
              {est.fee === 0 ? (
                <p className="font-semibold text-green-700">
                  🎉 {est.freeDeliveryReason ?? "No delivery fee"}
                </p>
              ) : (
                <p>
                  Delivery ₹{est.fee}
                  {est.extraKmForFree > 0 && (
                    <span className="text-primary">
                      {" "}
                      · add ₹{est.extraKmForFree} more for free delivery
                    </span>
                  )}
                </p>
              )}
            </div>
          )}
          {est && !required && (
            <p className="mt-2 text-xs text-muted-foreground">
              📍 {est.distanceKm.toFixed(1)} km from the cafe
            </p>
          )}
        </div>
      )}

      {/* structured address (delivery only) */}
      {required && (
        <>
          <input
            required
            value={address.apartment}
            onChange={(e) => onAddressChange({ ...address, apartment: e.target.value })}
            placeholder="Apartment / House / Flat no.*"
            aria-label="Apartment or house"
            className={inputCls}
          />
          <input
            value={address.landmark}
            onChange={(e) => onAddressChange({ ...address, landmark: e.target.value })}
            placeholder="Landmark (e.g. near Apollo hospital)"
            aria-label="Landmark"
            className={inputCls}
          />
        </>
      )}
    </div>
  );
}
