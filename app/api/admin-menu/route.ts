import { NextResponse } from "next/server";
import { fetchMenu } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const { items, source } = await fetchMenu();
  return NextResponse.json({ items, source });
}
