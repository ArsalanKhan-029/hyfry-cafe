"use client";

import { Leaf, Star, Clock } from "lucide-react";
import Image from "next/image";
import { useStore } from "@/components/StoreContext";

export default function Hero() {
  const { settings } = useStore();
  const heroSrc = settings.hero_image_url || "/menu/hero-spread.png";
  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-10 sm:px-6 sm:py-16 md:grid-cols-2">
        <div className="flex flex-col gap-5">
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold uppercase tracking-widest text-primary shadow-sm">
            <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
            Freshly made · Cafe
          </span>
          <h1 className="text-balance font-serif text-4xl leading-tight text-foreground sm:text-5xl lg:text-6xl">
            Comfort snacks, made to <span className="text-primary">crave</span>.
          </h1>
          <p className="max-w-md text-pretty text-base leading-relaxed text-muted-foreground">
            From sizzling burgers to steaming momos, HYFRY brings your favourite street-style
            bites straight from our cafe kitchen to your table or doorstep.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="#menu"
              className="inline-flex h-9 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
            >
              Start Your Order
            </a>
            <a
              href="#best-sellers"
              className="inline-flex h-9 items-center rounded-full border border-border bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              View Bestsellers
            </a>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Star className="h-4 w-4 fill-primary text-primary" aria-hidden="true" />
              <strong className="text-foreground">4.8</strong>&nbsp;(2.5k+ ratings)
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
              25–30 min delivery
            </span>
          </div>
        </div>
        <div className="relative">
          <div className="relative aspect-square overflow-hidden rounded-[2rem] border border-border shadow-xl">
            <Image
              src={heroSrc}
              alt="An assortment of HYFRY snacks including burgers, wraps, momos and fries"
              fill
              priority
              unoptimized={Boolean(settings.hero_image_url)}
              sizes="(min-width: 768px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
          <div className="absolute -bottom-4 -left-4 hidden rounded-2xl border border-border bg-card px-4 py-3 shadow-lg sm:block">
            <p className="font-serif text-2xl text-primary">100%</p>
            <p className="text-xs text-muted-foreground">Fresh &amp; hygienic</p>
          </div>
        </div>
      </div>
    </section>
  );
}
