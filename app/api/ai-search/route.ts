import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { fetchMenu } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "openai/gpt-oss-120b";

type Body = { query?: string };

export async function POST(req: NextRequest) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "AI not configured" }, { status: 500 });
  }

  const { query } = (await req.json()) as Body;
  const q = (query ?? "").trim();
  if (!q) {
    return NextResponse.json({ ids: [], reply: "" });
  }

  const { items } = await fetchMenu();
  const menuBrief = items
    .map(
      (i) =>
        `- id:${i.id} | ${i.name} | ${i.category} | ₹${i.price} | veg:${i.veg} | ${i.description}`
    )
    .join("\n");

  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.2,
        max_tokens: 1024,
        reasoning_effort: "low",
        messages: [
          {
            role: "system",
            content:
              "You are the menu assistant for HYFRY Cafe, a snack cafe. Given a customer craving in any wording, pick which menu items satisfy it. Respond ONLY with compact JSON: {\"ids\":[\"<item_id>\",...],\"reply\":\"<one short sentence>\"}. ids must come from the menu. Return 1-4 ids, best match first. If nothing matches, return an empty ids array and say so in reply. JSON only, no markdown fences.",
          },
          {
            role: "user",
            content: `Menu:\n${menuBrief}\n\nCustomer says: "${q}"`,
          },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return NextResponse.json({ ids: [], reply: "" });
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = data.choices?.[0]?.message?.content ?? "";
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return NextResponse.json({ ids: [], reply: "" });

    const parsed = JSON.parse(match[0]) as { ids?: string[]; reply?: string };
    const validIds = (parsed.ids ?? []).filter((id) =>
      items.some((i) => i.id === id)
    );
    return NextResponse.json({ ids: validIds.slice(0, 4), reply: parsed.reply ?? "" });
  } catch {
    return NextResponse.json({ ids: [], reply: "" });
  }
}
