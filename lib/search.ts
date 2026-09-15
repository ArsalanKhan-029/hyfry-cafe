/**
 * Fuzzy scoring for menu search. Returns a score where higher = better match,
 * or -1 when the query doesn't match at all.
 *
 * Signals: exact/prefix/substring matches on name, description words,
 * category, and badge ("bestseller", "chef's pick"…). Token-based so
 * "spicy momo" matches items containing both words anywhere.
 */
export function scoreMatch(query: string, target: string): number {
  const q = query.trim().toLowerCase();
  const t = target.toLowerCase();
  if (!q) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  if (t.includes(q)) return 60;
  // all query chars in order (e.g. "cbrg" → Crispy Burger)
  let i = 0;
  for (const ch of t) {
    if (ch === q[i]) i++;
    if (i === q.length) return 30;
  }
  return -1;
}

export type SearchableItem = {
  name: string;
  description: string;
  category: string;
  badge?: string | null;
  veg?: boolean;
};

export function searchScore(item: SearchableItem, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;

  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    // every token must match somewhere; score is the sum of best per-token scores
    let total = 0;
    for (const tok of tokens) {
      const s = Math.max(
        scoreMatch(tok, item.name) + 20, // name hits weigh most
        scoreMatch(tok, item.category) + 10,
        scoreMatch(tok, item.description),
        item.badge ? scoreMatch(tok, item.badge) : -1
      );
      if (s < 0) return -1;
      total += s;
    }
    return total;
  }

  return Math.max(
    scoreMatch(q, item.name) + 20,
    scoreMatch(q, item.category) + 10,
    scoreMatch(q, item.description),
    item.badge ? scoreMatch(q, item.badge) : -1,
    // aliases for common cravings
    scoreMatch(q, aliasOf(item))
  );
}

function aliasOf(item: SearchableItem): string {
  const n = item.name.toLowerCase();
  if (n.includes("momos") || n.includes("momo")) return "dumplings momo steamed wonton";
  if (n.includes("burger")) return "burger patty bun";
  if (n.includes("wrap")) return "wrap roll shawarma paratha";
  if (n.includes("fries")) return "fries chips french fries";
  if (n.includes("pizza")) return "pizza pan cheese";
  if (n.includes("sandwich")) return "sandwich toast grilled";
  if (n.includes("coffee")) return "coffee cold brew frappe";
  if (n.includes("nachos")) return "nachos tortilla chips cheese";
  if (item.veg === false) return "chicken nonveg meat";
  return "";
}

export type Suggestion = {
  label: string;
  sub?: string;
  kind: "item" | "category" | "tag";
};

/** Build suggestion chips for the current query (items + matching categories/tags). */
export function buildSuggestions(
  items: SearchableItem[],
  categories: string[],
  query: string
): Suggestion[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const out: Suggestion[] = [];

  for (const item of items) {
    const s = searchScore(item, q);
    if (s > 0) {
      out.push({ label: item.name, sub: item.category, kind: "item" });
    }
  }

  for (const c of categories) {
    if (scoreMatch(q, c) > 0) {
      out.push({ label: c, kind: "category" });
    }
  }

  const tags = ["bestseller", "chef's pick", "most loved", "veg only", "spicy"];
  for (const tag of tags) {
    if (scoreMatch(q, tag) > 0 || tag.includes(q)) {
      out.push({ label: tag, kind: "tag" });
    }
  }

  return out.slice(0, 7);
}
