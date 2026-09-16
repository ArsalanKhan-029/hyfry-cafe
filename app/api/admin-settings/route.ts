import "@/lib/server/dnsFix";
import { type NextRequest, NextResponse } from "next/server";
import {
  getShopSettings,
  adminValidateToken,
  serverAdminUpdateSettings,
} from "@/lib/server/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await getShopSettings();
    return NextResponse.json({ settings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to get settings" },
      { status: 500 }
    );
  }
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
    const body = await req.json();
    const patch = body.patch ?? body;
    if (!patch || typeof patch !== "object") {
      return NextResponse.json({ error: "Missing patch data" }, { status: 400 });
    }
    const settings = await serverAdminUpdateSettings(token, patch);
    return NextResponse.json({ ok: true, settings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update settings failed" },
      { status: 500 }
    );
  }
}
