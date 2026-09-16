import { modePrice } from "@/lib/modes";

export const MENU_CATEGORIES = [
  "All",
  "Burgers",
  "Chicken",
  "Wraps & Rolls",
  "Momos",
  "Snacks",
  "Waffles",
  "Sides",
  "Pizzas",
  "Beverages",
] as const;
export type MenuCategory = (typeof MENU_CATEGORIES)[number];

export type MenuItem = {
  id: string;
  name: string;
  description: string;
  price: number;
  price_delivery?: number;
  rating: number;
  category: Exclude<MenuCategory, "All">;
  image: string;
  image_url?: string;
  badge?: string;
  veg: boolean;
  available?: boolean;
  /** Discount % applied to the pick-up/dine-in price. */
  discount_pickup_dinein?: number | null;
  /** Discount % applied to the delivery (Order) price. */
  discount_delivery?: number | null;
  /** Master switch for this item's discounts. */
  discount_enabled?: boolean | null;
};

/** Resolve the discount percent for an item under a mode (0 when none/disabled). */
export function itemDiscountPct(
  item: Pick<MenuItem, "discount_pickup_dinein" | "discount_delivery" | "discount_enabled">,
  mode: "pickup" | "delivery" | "dinein"
): number {
  if (!item.discount_enabled) return 0;
  const pct =
    mode === "delivery" ? item.discount_delivery : item.discount_pickup_dinein;
  return Math.min(Math.max(pct ?? 0, 0), 90);
}

/** Final unit price for an item after mode discount (rounded to whole rupees). */
export function discountedPrice(
  item: MenuItem,
  mode: "pickup" | "delivery" | "dinein"
): number {
  const base = modePrice(item, mode);
  const pct = itemDiscountPct(item, mode);
  return Math.round(base * (1 - pct / 100));
}

export const MENU_ITEMS: MenuItem[] = [
  {
    id: "crispy-chicken-burger",
    name: "Crispy Chicken Burger",
    description: "Golden fried chicken, crisp lettuce & house mayo in a toasted brioche bun.",
    price: 189,
    rating: 4.8,
    category: "Burgers",
    image: "/menu/crispy-chicken-burger.png",
    badge: "Chef’s Pick",
    veg: false,
  },
  {
    id: "paneer-wrap",
    name: "Paneer Tikka Wrap",
    description: "Smoky tandoori paneer, onions & mint chutney rolled in a soft paratha.",
    price: 159,
    rating: 4.7,
    category: "Wraps & Rolls",
    image: "/menu/paneer-wrap.png",
    badge: "Bestseller",
    veg: true,
  },
  {
    id: "steamed-momos",
    name: "Steamed Veg Momos",
    description: "Hand-folded dumplings stuffed with veggies, served with fiery red chutney.",
    price: 119,
    rating: 4.9,
    category: "Momos",
    image: "/menu/steamed-momos.png",
    badge: "Most Loved",
    veg: true,
  },
  {
    id: "peri-peri-fries",
    name: "Peri Peri Loaded Fries",
    description: "Crispy fries tossed in tangy peri peri spice with a creamy dip.",
    price: 129,
    rating: 4.6,
    category: "Sides",
    image: "/menu/peri-peri-fries.png",
    veg: true,
  },
  {
    id: "tandoori-pizza",
    name: "Tandoori Paneer Pizza",
    description: "Personal pan pizza loaded with tandoori paneer & molten cheese.",
    price: 219,
    rating: 4.5,
    category: "Pizzas",
    image: "/menu/tandoori-pizza.png",
    veg: true,
  },
  {
    id: "grilled-sandwich",
    name: "Grilled Club Sandwich",
    description: "Triple-layer grilled sandwich with cheese, veggies & herbed butter.",
    price: 139,
    rating: 4.4,
    category: "Sides",
    image: "/menu/grilled-sandwich.png",
    veg: true,
  },
  {
    id: "cold-coffee",
    name: "Classic Cold Coffee",
    description: "Thick, frothy cold coffee topped with cream & chocolate drizzle.",
    price: 99,
    rating: 4.7,
    category: "Beverages",
    image: "/menu/cold-coffee.png",
    veg: true,
  },
  {
    id: "loaded-nachos",
    name: "Cheesy Loaded Nachos",
    description: "Corn nachos smothered in cheese, salsa & jalapeños.",
    price: 149,
    rating: 4.5,
    category: "Sides",
    image: "/menu/loaded-nachos.png",
    veg: true,
  },
];
