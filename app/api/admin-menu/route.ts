import "@/lib/server/dnsFix";
import { type NextRequest, NextResponse } from "next/server";
import { fetchMenuForAdmin } from "@/lib/supabase";
import {
  adminValidateToken,
  serverAdminUpdateItem,
  serverAdminAddItem,
  serverAdminDeleteItem,
} from "@/lib/server/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET() {
  const { items, source } = await fetchMenuForAdmin();
  return NextResponse.json({ items, source });
}

export async function PUT(req: NextRequest) {
  const token = req.headers.get("x-admin-token");
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const check = await adminValidateToken(token);
  if (!check.ok && !check.networkError) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id, patch } = await req.json();
    if (!id || !patch) {
      return NextResponse.json({ error: "Missing id or patch" }, { status: 400 });
    }
    await serverAdminUpdateItem(token, id, patch);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update failed" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const token = req.headers.get("x-admin-token");
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const check = await adminValidateToken(token);
  if (!check.ok && !check.networkError) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const item = await req.json();
    if (!item || !item.id || !item.name) {
      return NextResponse.json({ error: "Invalid item data" }, { status: 400 });
    }
    await serverAdminAddItem(token, item);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Add failed" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const token = req.headers.get("x-admin-token");
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const check = await adminValidateToken(token);
  if (!check.ok && !check.networkError) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing id parameter" }, { status: 400 });
    }
    await serverAdminDeleteItem(token, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Delete failed" },
      { status: 500 }
    );
  }
}
