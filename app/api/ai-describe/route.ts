import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-120b";

type Body = { name?: string; category?: string };

export async function POST(req: NextRequest) {
  const { name, category } = (await req.json()) as Body;
  if (!name?.trim()) {
    return NextResponse.json({ error: "Item name is required" }, { status: 400 });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    // Sensible offline fallback so the feature still works without a key.
    return NextResponse.json({ description: fallbackDescription(name, category) });
  }

  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.6,
        max_tokens: 120,
        reasoning_effort: "low",
        messages: [
          {
            role: "system",
            content:
              "You are the menu writer for HYFRY, an Indian cafe famous for burgers, wraps, momos, pizzas, waffles, fries and beverages. " +
              "Given only a dish name, write ONE short appetizing menu description (12–20 words). " +
              "Base it strictly on the dish name: name its 2–3 star ingredients and a crave-worthy texture cue (crispy, smoky, molten, creamy…). " +
              "Warm, inviting tone. No emojis, no quotes, no prices, no marketing fluff. Reply with the description text only.",
          },
          {
            role: "user",
            content: `Dish name: "${name.trim()}"${category ? ` (menu category: ${category})` : ""}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      return NextResponse.json({ description: fallbackDescription(name, category) });
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const description = data.choices?.[0]?.message?.content?.trim().replace(/^["']|["']$/g, "");
    if (!description) {
      return NextResponse.json({ description: fallbackDescription(name, category) });
    }

    return NextResponse.json({ description });
  } catch {
    return NextResponse.json({ description: fallbackDescription(name, category) });
  }
}

/** Template description used when the AI is unavailable. */
function fallbackDescription(name: string, category?: string): string {
  const n = name.toLowerCase();
  if (n.includes("burger"))
    return `Juicy patty stacked with fresh veggies and creamy mayo in a soft toasted bun.`;
  if (n.includes("pizza"))
    return `Hand-stretched base loaded with melty cheese and bold desi toppings, baked to perfection.`;
  if (n.includes("momo") || n.includes("dumpling"))
    return `Soft hand-folded dumplings steamed fresh, served with our fiery red chutney.`;
  if (n.includes("wrap") || n.includes("roll"))
    return `A hearty filling rolled into a warm flaky paratha with tangy chutney in every bite.`;
  if (n.includes("fries"))
    return `Golden crispy fries tossed in signature spices, served hot with a creamy dip.`;
  if (n.includes("sandwich"))
    return `Grilled to golden crisp with melty cheese and crunchy fresh veggies inside.`;
  if (n.includes("coffee"))
    return `Chilled, thick and frothy — brewed strong and finished with a silky top.`;
  if (n.includes("waffle"))
    return `Crisp golden waffle with a soft centre, drizzled with chocolate sauce.`;
  return `Freshly made ${category ? category.toLowerCase().replace(/s$/, "") : "snack"} from the HYFRY cafe kitchen — simple, honest and full of flavour.`;
}
