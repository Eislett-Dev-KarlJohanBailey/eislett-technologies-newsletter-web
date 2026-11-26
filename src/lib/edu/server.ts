import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  eduApiHeaders,
  getEduApiBaseUrl,
  SESSION_COOKIE,
  sessionCookieSecure,
} from "./config";
import { authSessionSchema, type AuthSession } from "./schemas";

export class EduApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "EduApiError";
  }
}

export async function eduFetch(
  path: string,
  init: RequestInit & { token?: string | null } = {},
): Promise<Response> {
  const { token, headers: initHeaders, ...rest } = init;
  const base = getEduApiBaseUrl();
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const headers = eduApiHeaders(initHeaders, token);

  try {
    return await fetch(`${base}${normalized}`, {
      ...rest,
      headers,
      cache: "no-store",
    });
  } catch (error) {
    throw new EduApiError(
      503,
      "unavailable",
      error instanceof Error
        ? error.message
        : "The authentication service is unavailable.",
    );
  }
}

export async function parseJsonSafe(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  if (text.length > 65_536) {
    throw new EduApiError(502, "bad_gateway", "Oversized upstream response.");
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new EduApiError(502, "bad_gateway", "Invalid upstream JSON.");
  }
}

export function readErrorMessage(
  status: number,
  body: unknown,
  fallback: string,
): { code: string; message: string } {
  const parsed = body as
    | {
        error?: { code?: string; message?: string };
        code?: string;
        title?: string;
        detail?: string;
      }
    | null;
  const nested = parsed?.error;
  const code = nested?.code ?? parsed?.code ?? `http_${status}`;
  const message =
    nested?.message ?? parsed?.detail ?? parsed?.title ?? fallback;
  return { code, message };
}

export function isAuthSession(value: unknown): value is AuthSession {
  return authSessionSchema.safeParse(value).success;
}

export function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: sessionCookieSecure(),
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export async function readSessionToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value ?? null;
}

export function jsonError(
  status: number,
  code: string,
  message: string,
): NextResponse {
  return noStore(NextResponse.json({ error: { code, message } }, { status }));
}

export function noStore<T extends NextResponse>(response: T): T {
  response.headers.set("cache-control", "no-store");
  return response;
}

export { SESSION_COOKIE };
