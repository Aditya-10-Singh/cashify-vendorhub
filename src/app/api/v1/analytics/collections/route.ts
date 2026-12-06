import { NextRequest, NextResponse } from "next/server";
import { handleApiError, requireRole } from "@/lib/auth";
import { getCollectionAndCategoryAnalytics } from "@/services/analytics";

export async function GET(req: NextRequest) {
  try {
    await requireRole(["admin"]);
    const { searchParams } = new URL(req.url);
    const data = await getCollectionAndCategoryAnalytics({
      range: searchParams.get("range"),
      from: searchParams.get("from"),
      to: searchParams.get("to"),
      city: searchParams.get("city"),
      category: searchParams.get("category"),
    });
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
