"use client";

import { Flame } from "lucide-react";
import { useMemo, useState } from "react";
import { MENU_CATEGORIES, type MenuCategory } from "@/lib/menu";
import { searchScore } from "@/lib/search";
import MenuItemCard from "@/components/MenuItemCard";
import { useStore } from "@/components/StoreContext";

export function BestSellers() {
  const { menuItems } = useStore();
  const bestSellers = menuItems.filter((i) => i.badge);
  if (bestSellers.length === 0) return null;
  return (
    <section id="best-sellers" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <span className="mb-1 flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-primary">
            <Flame className="h-4 w-4" aria-hidden="true" />
            Crowd favourites
          </span>
          <h2 className="font-serif text-3xl text-foreground sm:text-4xl">Best Sellers</h2>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {bestSellers.map((item) => (
          <MenuItemCard key={item.id} item={item} />
        ))}
      </div>
    </section>
  );
}

export default function MenuSection({ query, aiIds }: { query: string; aiIds?: string[] | null }) {
  const { menuItems } = useStore();
  const [category, setCategory] = useState<MenuCategory>("All");

  const filtered = useMemo(() => {
    // AI results mode: show only the AI-picked items, ranked
    if (aiIds !== null && aiIds !== undefined) {
      return aiIds
        .map((id) => menuItems.find((i) => i.id === id))
        .filter((i): i is (typeof menuItems)[number] => Boolean(i));
    }

    const q = query.trim();

    // items matching search; badged (bestseller) items always float to top
    const matching = menuItems
      .map((item) => ({
        item,
        score: q === "" ? 0 : searchScore(item, q),
      }))
      .filter((x) => x.score >= 0)
      .filter((x) => category === "All" || x.item.category === category)
      .sort((a, b) => {
        const aBest = a.item.badge ? 1 : 0;
        const bBest = b.item.badge ? 1 : 0;
        if (q !== "") return b.score - a.score || bBest - aBest;
        return bBest - aBest;
      })
      .map((x) => x.item);

    return matching;
  }, [menuItems, category, query]);

  return (
    <section id="menu" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-6">
        <span className="mb-1 block text-sm font-semibold uppercase tracking-widest text-primary">
          Explore everything
        </span>
        <h2 className="font-serif text-3xl text-foreground sm:text-4xl">Our Full Menu</h2>
      </div>
      <div className="mb-8 flex flex-wrap gap-2">
        {MENU_CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            aria-pressed={category === c}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors ${
              category === c
                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                : "border-border bg-card text-foreground hover:border-primary hover:text-primary"
            }`}
          >
            {c}
          </button>
        ))}
      </div>
      {filtered.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">
          No snacks match your search — try another craving!
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((item) => (
            <MenuItemCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}
