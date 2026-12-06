import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/db/client";
import { attachSessionCookie, handleApiError } from "@/lib/auth";
import { verifyPassword } from "@/lib/security";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Valid email and password are required." }, { status: 400 });
    }
    const { email, password } = parsed.data;

    const userRes = await query<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      role: "vendor" | "agent" | "admin";
      is_active: boolean;
    }>(
      "SELECT id, email, password_hash, full_name, role, is_active FROM users WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL",
      [email]
    );

    const user = userRes.rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }
    if (!user.is_active) {
      return NextResponse.json({ error: "Account is deactivated. Contact Cashify Admin." }, { status: 403 });
    }

    let vendorId: string | null = null;
    let agentId: string | null = null;

    if (user.role === "vendor") {
      const vRes = await query<{ id: string }>("SELECT id FROM vendors WHERE user_id = $1 AND deleted_at IS NULL", [user.id]);
      vendorId = vRes.rows[0]?.id ?? null;
    } else if (user.role === "agent") {
      const aRes = await query<{ id: string }>("SELECT id FROM agents WHERE user_id = $1", [user.id]);
      agentId = aRes.rows[0]?.id ?? null;
    }

    const res = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        vendorId,
        agentId,
      },
    });

    return attachSessionCookie(res, {
      userId: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      vendorId,
      agentId,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
