import { NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/auth";
import { resetAndReseedDatabase } from "@/db/seed-data";

export async function POST() {
  try {
    await requireRole(["admin"]);
    await resetAndReseedDatabase();
    return NextResponse.json({
      ok: true,
      message: "Demo database reset and reseeded with 20 vendors, 5 agents, 150 devices, and 20 batches.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
