"use client";

import Image from "next/image";
import { ShieldCheck } from "lucide-react";
import { MODE_META, MODES } from "@/lib/modes";
import { useStore } from "@/components/StoreContext";

export default function WelcomeOverlay({
  onAdminClick,
}: {
  onAdminClick?: () => void;
}) {
  const { mode, setMode, settings } = useStore();
  if (mode) return null;

  return (
    <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-8 bg-background px-4 text-center">
      <div className="flex flex-col items-center gap-3">
        <Image
          src={settings.hero_image_url || "/hyfry-logo.png"}
          alt="HYFRY Cafe logo"
          width={96}
          height={96}
          priority
          unoptimized={Boolean(settings.hero_image_url)}
          className={`h-20 w-20 rounded-full object-cover ring-2 ring-primary/30 sm:h-24 sm:w-24 ${
            settings.hero_image_url ? "" : ""
          }`}
        />
        <h1 className="font-serif text-3xl text-foreground sm:text-4xl">
          Welcome to <span className="text-primary">HYFRY CAFE</span>
        </h1>
        <p className="text-sm text-muted-foreground">
          How would you like to enjoy your snacks today?
        </p>
      </div>

      <div className="grid w-full max-w-3xl grid-cols-1 gap-4 sm:grid-cols-3">
        {MODES.map((m) => {
          const meta = MODE_META[m];
          return (
            <button
              key={m}
              onClick={() => setMode(m)}
              className="group flex flex-col items-center gap-1 rounded-3xl border border-border bg-card px-6 py-8 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary hover:shadow-lg"
            >
              <span className="text-4xl transition-transform duration-300 group-hover:scale-110">
                {meta.icon}
              </span>
              <span className="font-serif text-xl text-foreground">{meta.label}</span>
              <span className="text-xs text-muted-foreground">{meta.tagline}</span>
              <span className="mt-2 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-primary">
                {meta.eta}
              </span>
            </button>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground">
        You can switch anytime from the header.
      </p>

      {onAdminClick && (
        <button
          onClick={onAdminClick}
          aria-label="Admin login"
          title="Admin login"
          className="absolute bottom-5 right-5 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card/90 text-muted-foreground shadow-sm backdrop-blur transition-colors hover:border-primary hover:text-primary"
        >
          <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
