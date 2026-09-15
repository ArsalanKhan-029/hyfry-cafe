import { NextResponse } from "next/server";
import { fetchMenuForAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const { items, source } = await fetchMenuForAdmin();
  return NextResponse.json({ items, source });
}
