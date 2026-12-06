import { NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/auth";
import { getSettlementAnalytics } from "@/services/analytics";

export async function GET() {
  try {
    await requireRole(["admin"]);
    const data = await getSettlementAnalytics();
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
