import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/auth";
import { getVendorPerformanceAnalytics } from "@/services/analytics";

export async function GET(req: NextRequest) {
  try {
    await requireRole(["admin"]);
    const { searchParams } = new URL(req.url);
    const data = await getVendorPerformanceAnalytics({
      city: searchParams.get("city"),
    });
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
