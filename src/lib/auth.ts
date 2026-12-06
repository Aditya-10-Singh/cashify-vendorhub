import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { query } from "@/db/client";
import { signSessionToken, verifySessionToken, type SessionPayload } from "./security";

export const SESSION_COOKIE_NAME = "vendorhub_session";

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export async function getSessionFromCookies(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function requireSession(): Promise<SessionPayload> {
  const session = await getSessionFromCookies();
  if (!session) {
    throw new AuthError("Authentication required. Please sign in.", 401);
  }
  const res = await query<{ id: string; is_active: boolean; role: string }>(
    "SELECT id, is_active, role FROM users WHERE id = $1 AND deleted_at IS NULL",
    [session.userId]
  );
  const user = res.rows[0];
  if (!user || !user.is_active) {
    throw new AuthError("Account is inactive or unavailable.", 401);
  }
  return session;
}

export async function requireRole(
  allowedRoles: Array<"vendor" | "agent" | "admin">
): Promise<SessionPayload> {
  const session = await requireSession();
  if (!allowedRoles.includes(session.role)) {
    throw new AuthError(
      `Forbidden: ${session.role} role does not have access to this resource.`,
      403
    );
  }
  return session;
}

export function attachSessionCookie(
  res: NextResponse,
  payload: Omit<SessionPayload, "exp">
): NextResponse {
  const token = signSessionToken(payload);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24,
  });
  return res;
}

export function clearSessionCookie(res: NextResponse): NextResponse {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err && typeof err === "object" && "status" in err && typeof (err as { status: unknown }).status === "number") {
    const status = (err as { status: number }).status;
    const message = (err as { message?: string }).message || "Request failed";
    return NextResponse.json({ error: message }, { status });
  }
  console.error("[VendorHub API Error]", err);
  const message = err instanceof Error ? err.message : "Internal server error";
  return NextResponse.json({ error: message }, { status: 500 });
}
