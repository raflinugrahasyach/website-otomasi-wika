import { NextResponse } from "next/server";
import { getSnapshot, mutate } from "@/lib/data-service";
import type { Mutation } from "@/lib/types";

export async function GET() {
  try {
    return NextResponse.json(await getSnapshot(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal memuat data" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const m = (await req.json()) as Mutation;
    if (!m || typeof m !== "object" || !("op" in m)) return NextResponse.json({ error: "Permintaan tidak valid" }, { status: 400 });
    return NextResponse.json(await mutate(m));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal menyimpan data" }, { status: 500 });
  }
}
