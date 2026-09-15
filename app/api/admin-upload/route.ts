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

  const valid = await adminValidateToken(token);
  if (!valid) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "Image must be under 5 MB" }, { status: 400 });
    }
    if (!file.type.startsWith("image/")) {
      return NextResponse.json({ error: "Only image files are allowed" }, { status: 400 });
    }

    try {
      // Preferred: Supabase Storage (authorized via the admin token header)
      const url = await uploadMenuImage(UPLOAD_BUCKET, file, token);
      return NextResponse.json({ url });
    } catch (err) {
      // Fallback: store locally so the cafe can keep working even when
      // Supabase is unreachable from this network (DNS issues etc.)
      const url = await saveLocally(file);
      console.warn(
        "Supabase upload failed, saved locally instead:",
        err instanceof Error ? err.message : err
      );
      return NextResponse.json({ url, storage: "local" });
    }
  } catch (e) {
    console.error("menu image upload failed:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Upload failed" },
      { status: 500 }
    );
  }
}

async function saveLocally(file: File): Promise<string> {
  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
  const name = `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext || "png"}`;
  await mkdir(UPLOAD_DIR, { recursive: true });
  const buf = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(UPLOAD_DIR, name), buf);
  return `/menu/uploaded/${name}`;
}
