import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/auth";
import { getVerificationAnalytics } from "@/services/analytics";

export async function GET(req: NextRequest) {
  try {
    await requireRole(["admin"]);
    const { searchParams } = new URL(req.url);
    const data = await getVerificationAnalytics({
      range: searchParams.get("range"),
      from: searchParams.get("from"),
      to: searchParams.get("to"),
    });
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
