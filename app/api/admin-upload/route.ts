import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { adminValidateToken, UPLOAD_BUCKET, uploadMenuImage } from "@/lib/server/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UPLOAD_DIR = path.join(process.cwd(), "public", "menu", "uploaded");

export async function POST(req: NextRequest) {
  const token = req.headers.get("x-admin-token");
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Parse & validate the file first so a local save is always possible.
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }
  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: "Image must be under 5 MB" }, { status: 400 });
  }
  if (!file.type.startsWith("image/")) {
    return NextResponse.json({ error: "Only image files are allowed" }, { status: 400 });
  }

  const check = await adminValidateToken(token);
  if (!check.ok) {
    if (!check.networkError) {
      // Token genuinely invalid — reject.
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    // Supabase unreachable: verify the token's shape only, then continue to
    // the local fallback so the cafe can keep working while the platform
    // is down. Sessions are random UUIDs minted by admin_login.
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token);
    if (!isUuid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  if (check.ok) {
    try {
      const url = await uploadMenuImage(UPLOAD_BUCKET, file, token);
      return NextResponse.json({ url });
    } catch (err) {
      const localUrl = await saveLocally(file);
      console.warn(
        "Supabase upload failed, saved locally:",
        err instanceof Error ? err.message : err
      );
      return NextResponse.json({ url: localUrl, storage: "local" });
    }
  }

  // Network-down path: local storage only.
  const localUrl = await saveLocally(file);
  return NextResponse.json({ url: localUrl, storage: "local" });
}

async function saveLocally(file: File): Promise<string> {
  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
  const name = `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext || "png"}`;
  await mkdir(UPLOAD_DIR, { recursive: true });
  const buf = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(UPLOAD_DIR, name), buf);
  return `/menu/uploaded/${name}`;
}
