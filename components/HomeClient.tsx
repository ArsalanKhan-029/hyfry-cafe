"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ShoppingBag, Sparkles, X, ShieldCheck } from "lucide-react";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import MenuSection, { BestSellers } from "@/components/MenuSection";
import Footer from "@/components/Footer";
import CartDrawer from "@/components/CartDrawer";
import WelcomeOverlay from "@/components/WelcomeOverlay";
import AdminLoginModal from "@/components/AdminLoginModal";
import { StoreProvider, useStore } from "@/components/StoreContext";
import type { MenuItem } from "@/lib/menu";
import type { ShopSettings } from "@/lib/shop";

export default function HomeClient({
  menuItems,
  settings,
  children,
}: {
  menuItems: MenuItem[];
  settings: ShopSettings;
  children?: React.ReactNode;
}) {
  return (
    <StoreProvider initialItems={menuItems} initialSettings={settings}>
      <Shell>{children}</Shell>
    </StoreProvider>
  );
}

function Shell({ children }: { children?: React.ReactNode }) {
  const [query, setQuery] = useState("");
  const [aiIds, setAiIds] = useState<string[] | null>(null);
  const [aiReply, setAiReply] = useState("");
  const { totalCount, totalPrice, openCart, mode } = useStore();
  const [mounted, setMounted] = useState(false);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  useEffect(() => setMounted(true), []);

  function handleSuggestion(label: string, kind: "item" | "category" | "tag") {
    if (kind === "tag" && label.toLowerCase().includes("bestseller")) {
      document.getElementById("best-sellers")?.scrollIntoView({ behavior: "smooth" });
      setQuery("");
      setAiIds(null);
      return;
    }
    setAiIds(null);
    setQuery(label);
    document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" });
  }

  function handleAiResults(ids: string[], reply: string) {
    setAiIds(ids.length > 0 ? ids : []);
    setAiReply(ids.length > 0 ? reply : reply || "Couldn't find a match — try different words?");
  }

  return (
    <div id="top" className="relative min-h-dvh">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 flex items-center justify-center"
      >
        <div
          className="h-[70vmin] w-[70vmin] bg-contain bg-center bg-no-repeat opacity-[0.04]"
          style={{ backgroundImage: "url(/hyfry-logo.png)" }}
        />
      </div>
      <WelcomeOverlay onAdminClick={() => setShowAdminLogin(true)} />
      <Header
        query={query}
        onQueryChange={(q) => {
          setQuery(q);
          if (aiIds) setAiIds(null);
        }}
        onSelectSuggestion={handleSuggestion}
        onAiResults={handleAiResults}
      />
      <main>
        {children}
        <Hero />
        <BestSellers />
        <MenuSection query={query} aiIds={aiIds} />
        {aiIds !== null && (
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pb-2 sm:px-6">
            <div className="flex flex-1 items-center gap-2 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm text-foreground">
              <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                {aiReply || (aiIds.length > 0 ? "Here's what we found for you:" : "")}
              </span>
            </div>
            <button
              onClick={() => {
                setAiIds(null);
                setAiReply("");
              }}
              aria-label="Clear AI results"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground hover:border-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </main>
      <Footer />
      <CartDrawer />

      {/* Small admin icon on the starting page, bottom-right */}
      <button
        onClick={() => setShowAdminLogin(true)}
        aria-label="Admin login"
        title="Admin login"
        className="fixed bottom-4 right-4 z-40 flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card/90 text-muted-foreground shadow-sm backdrop-blur transition-colors hover:border-primary hover:text-primary"
      >
        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
      </button>

      {showAdminLogin && <AdminLoginModal onClose={() => setShowAdminLogin(false)} />}

      {mounted && totalCount > 0 && (
        <button
          onClick={openCart}
          className="fixed inset-x-4 bottom-4 z-40 flex items-center justify-between rounded-full bg-primary px-5 py-3 text-primary-foreground shadow-2xl transition-transform active:scale-[0.99] md:hidden"
        >
          <span className="flex items-center gap-2 text-sm font-semibold">
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            {totalCount} item{totalCount === 1 ? "" : "s"}
            {mode && (
              <span className="opacity-70">
                · {mode === "delivery" ? "Order" : mode === "pickup" ? "Pick-up" : "Dine-in"}
              </span>
            )}
          </span>
          <span className="font-serif text-lg">₹{totalPrice} →</span>
        </button>
      )}
    </div>
  );
}
