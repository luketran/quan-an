import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { q1 } from "./db";

const COOKIE = "qa_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export type User = { id: number; username: string; name: string; role: "owner" | "staff" };

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s) {
    if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET is not set");
    return new TextEncoder().encode("dev-only-secret-change-me");
  }
  return new TextEncoder().encode(s);
}

export async function createSession(userId: number) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

/**
 * Temporary switch: with AUTH_DISABLED=1 nobody has to log in, and anyone who opens
 * the app acts as the shop owner. Turn it off by removing the env var.
 */
export function authDisabled() {
  return process.env.AUTH_DISABLED === "1";
}

async function sessionUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const user = await q1<User>(
      `SELECT id, username, name, role FROM staff WHERE id = $1 AND active`,
      [payload.uid],
    );
    return user ?? null;
  } catch {
    return null;
  }
}

export async function getUser(): Promise<User | null> {
  const user = await sessionUser();
  if (user || !authDisabled()) return user;
  const owner = await q1<User>(
    `SELECT id, username, name, role FROM staff WHERE role = 'owner' AND active ORDER BY id LIMIT 1`,
  );
  return owner ?? null;
}

export async function requireUser(): Promise<User> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireOwner(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "owner") redirect("/");
  return user;
}
