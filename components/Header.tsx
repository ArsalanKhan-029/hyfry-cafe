"use client";

import { useEffect, useRef, useState } from "react";
import { Search, ShoppingBag, X, Sparkles, Loader2 } from "lucide-react";
import Image from "next/image";
import { MODE_META } from "@/lib/modes";
import { buildSuggestions } from "@/lib/search";
import { MENU_CATEGORIES } from "@/lib/menu";
import { useStore } from "@/components/StoreContext";

export default function Header({
  query,
  onQueryChange,
  onSelectSuggestion,
  onAiResults,
}: {
  query: string;
  onQueryChange: (v: string) => void;
  onSelectSuggestion: (label: string, kind: "item" | "category" | "tag") => void;
  onAiResults: (ids: string[], reply: string) => void;
}) {
  const { mode, clearMode, openCart, totalCount, menuItems } = useStore();
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  const suggestions = buildSuggestions(
    menuItems,
    MENU_CATEGORIES.filter((c) => c !== "All"),
    query
  );

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  async function askAi() {
    const q = query.trim();
    if (!q || aiBusy) return;
    setAiBusy(true);
    setShowSuggestions(false);
    try {
      const res = await fetch("/api/ai-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      const data = (await res.json()) as { ids: string[]; reply: string };
      onAiResults(data.ids ?? [], data.reply ?? "");
      document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" });
    } finally {
      setAiBusy(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:h-20 sm:gap-4 sm:px-6">
        <a href="#top" className="flex shrink-0 items-center gap-2">
          <Image
            src="/hyfry-logo.png"
            alt="HYFRY Cafe logo"
            width={56}
            height={56}
            priority
            className="h-10 w-10 rounded-full object-cover ring-1 ring-border sm:h-12 sm:w-12"
          />
          <span className="hidden flex-col leading-none lg:flex">
            <span className="font-serif text-xl tracking-wide text-primary">HYFRY</span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">
              Snacks &amp; More
            </span>
          </span>
        </a>

        {mode ? (
          <button
            onClick={clearMode}
            title="Switch ordering mode"
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
          >
            <span>{MODE_META[mode].icon}</span>
            <span className="hidden sm:inline">{MODE_META[mode].label}</span>
          </button>
        ) : (
          <button
            onClick={clearMode}
            className="shrink-0 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground"
          >
            Set mode
          </button>
        )}

        <div ref={searchWrapRef} className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            placeholder="Craving something? Search or ask AI…"
            aria-label="Search the menu"
            value={query}
            onChange={(e) => {
              onQueryChange(e.target.value);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter") askAi();
            }}
            className="h-10 w-full rounded-full border border-border bg-card pl-10 pr-9 text-sm text-foreground shadow-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/30"
          />
          {query && (
            <button
              onClick={() => onQueryChange("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          {showSuggestions && query.trim() !== "" && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
              <button
                onClick={askAi}
                disabled={aiBusy}
                className="flex w-full items-center gap-2 border-b border-border bg-primary/5 px-4 py-2.5 text-left text-sm font-semibold text-primary transition-colors hover:bg-primary/10 disabled:opacity-60"
              >
                {aiBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )}
                {aiBusy ? "Thinking…" : `Ask AI: “${query.trim()}”`}
              </button>
              {suggestions.map((s, i) => (
                <button
                  key={`${s.kind}-${s.label}-${i}`}
                  onClick={() => {
                    onSelectSuggestion(s.label, s.kind);
                    setShowSuggestions(false);
                  }}
                  className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition-colors last:rounded-b-2xl hover:bg-muted"
                >
                  <span className="font-medium text-foreground">{s.label}</span>
                  {s.sub && (
                    <span className="text-xs text-muted-foreground">{s.sub}</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          onClick={openCart}
          className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:border-primary hover:text-primary"
          aria-label={`Open cart, ${totalCount} items`}
        >
          <ShoppingBag className="h-5 w-5" aria-hidden="true" />
          {totalCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {totalCount}
            </span>
          )}
        </button>
      </div>

    </header>
  );
}
