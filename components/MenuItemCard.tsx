"use client";

import { Star, Plus, Minus } from "lucide-react";
import Image from "next/image";
import type { MenuItem } from "@/lib/menu";
import { itemDiscountPct } from "@/lib/menu";
import { modePrice } from "@/lib/modes";
import { useStore } from "@/components/StoreContext";

export function VegBadge({ veg }: { veg: boolean }) {
  return (
    <span
      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border ${
        veg ? "border-green-600" : "border-red-600"
      }`}
      aria-label={veg ? "Vegetarian" : "Non-vegetarian"}
      title={veg ? "Veg" : "Non-veg"}
    >
      <span className={`h-2 w-2 rounded-full ${veg ? "bg-green-600" : "bg-red-600"}`} />
    </span>
  );
}

/** Remote (uploaded) images skip next/image optimization so the server never has to fetch them. */
export function isRemoteImage(src: string): boolean {
  return /^https?:\/\//i.test(src);
}

export default function MenuItemCard({ item }: { item: MenuItem }) {
  const { add, remove, lines, mode } = useStore();
  const line = lines.find((l) => l.item.id === item.id);
  const activeMode = mode ?? "dinein";
  const base = modePrice(item, activeMode);
  const pct = itemDiscountPct(item, activeMode);
  const price = Math.round(base * (1 - pct / 100));

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg">
      <div className="relative aspect-[4/3] overflow-hidden">
        <Image
          src={item.image_url || item.image || "/menu/waffle-placeholder.svg"}
          alt={item.name || "Menu item"}
          fill
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
          unoptimized={isRemoteImage(item.image_url || item.image || "")}
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
        {item.badge && (
          <span className="absolute left-3 top-3 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-primary-foreground shadow-sm">
            {item.badge}
          </span>
        )}
        <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-card/90 px-2 py-1 text-xs font-semibold text-foreground shadow-sm backdrop-blur">
          <Star className="h-3.5 w-3.5 fill-primary text-primary" aria-hidden="true" />
          {item.rating.toFixed(1)}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-center gap-2">
          <VegBadge veg={item.veg} />
          <h3 className="font-serif text-lg leading-tight text-foreground">{item.name}</h3>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{item.description}</p>
        <div className="mt-auto flex items-center justify-between pt-3">
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-xl text-foreground">₹{price}</span>
            {pct > 0 && (
              <>
                <span className="text-sm text-muted-foreground line-through">₹{base}</span>
                <span className="rounded-full bg-green-100 px-1.5 py-0.5 text-[11px] font-bold text-green-700">
                  {pct}% OFF
                </span>
              </>
            )}
          </div>
          {line ? (
            <div className="flex items-center gap-2 rounded-full bg-primary px-1.5 py-1 text-primary-foreground shadow-sm">
              <button
                onClick={() => remove(item.id)}
                aria-label={`Remove one ${item.name}`}
                className="flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-primary/80"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="w-4 text-center text-sm font-bold">{line.qty}</span>
              <button
                onClick={() => add(item)}
                aria-label={`Add one ${item.name}`}
                className="flex h-6 w-6 items-center justify-center rounded-full transition-colors hover:bg-primary/80"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => add(item)}
              className="inline-flex items-center rounded-full bg-primary px-3 py-1.5 text-[0.8rem] font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
            >
              <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
              Add
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
