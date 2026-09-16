"use client";

import { MapPin, Phone, Clock, MessageCircle, Instagram } from "lucide-react";
import Image from "next/image";
import { SHOP, getWhatsAppUrl, getTelUrl, formatPhoneDisplay } from "@/lib/delivery";
import { useStore } from "@/components/StoreContext";

export default function Footer() {
  const { settings } = useStore();
  const adminWa = settings?.adminWhatsapp;
  const telUrl = getTelUrl(adminWa);
  const waUrl = getWhatsAppUrl(adminWa);
  const displayPhone = formatPhoneDisplay(adminWa);

  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Image
              src="/hyfry-logo.png"
              alt="HYFRY Cafe logo"
              width={48}
              height={48}
              className="h-12 w-12 rounded-full object-cover ring-1 ring-border"
            />
            <div className="flex flex-col leading-none">
              <span className="font-serif text-2xl text-primary">HYFRY</span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-muted-foreground">
                Snacks &amp; More
              </span>
            </div>
          </div>
          <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
            A cozy cafe serving freshly made street-style snacks with love, to your table or
            doorstep.
          </p>
        </div>

        <div className="text-sm">
          <h3 className="mb-3 font-serif text-lg text-foreground">Reach Us</h3>
          <ul className="space-y-2 text-muted-foreground">
            <li>
              <a
                href={SHOP.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-2 transition-colors hover:text-primary"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                {SHOP.address}
              </a>
            </li>
            <li>
              <a
                href={telUrl}
                className="flex items-center gap-2 transition-colors hover:text-primary"
              >
                <Phone className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                {displayPhone}
              </a>
            </li>
            <li>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 transition-colors hover:text-primary"
              >
                <MessageCircle className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                WhatsApp us
              </a>
            </li>
            <li>
              <a
                href={SHOP.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 transition-colors hover:text-primary"
              >
                <Instagram className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                @hyfrycafe on Instagram
              </a>
            </li>
            <li className="flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              11:00 AM – 11:00 PM
            </li>
          </ul>
        </div>

        <div className="text-sm">
          <h3 className="mb-3 font-serif text-lg text-foreground">Hungry?</h3>
          <p className="mb-4 text-muted-foreground">
            Order now and get your favourite snacks delivered hot &amp; fresh.
          </p>
          <a
            href="#menu"
            className="inline-flex items-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
          >
            Start Order
          </a>
        </div>

        <div className="text-sm">
          <h3 className="mb-3 font-serif text-lg text-foreground">Khan Web DevOps</h3>
          <p className="mb-3 text-muted-foreground">
            Contact me to create a personalized website for your business.
          </p>
          <a
            href="https://wa.me/919949123020"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            WhatsApp: +91 99491 23020
          </a>
        </div>
      </div>
      <div className="border-t border-border py-4 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} HYFRY Cafe. All rights reserved.
      </div>
    </footer>
  );
}
