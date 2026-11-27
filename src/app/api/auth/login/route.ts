import { NextResponse } from "next/server";
import { isNewsletterMockEnabled } from "@/lib/edu/config";
import {
  createMockSession,
  mockSessionMaxAgeSeconds,
} from "@/lib/edu/mock";
import {
  EduApiError,
  eduFetch,
  isAuthSession,
  mockJson,
  noStore,
  parseJsonSafe,
  readErrorMessage,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/edu/server";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };
    const email = body.email?.trim() ?? "";
    const password = body.password ?? "";
    if (!email || !password) {
      return noStore(
        NextResponse.json(
          {
            error: {
              code: "validation",
              message: "Email and password are required.",
            },
          },
          { status: 400 },
        ),
      );
    }

    if (isNewsletterMockEnabled()) {
      const session = createMockSession({ email });
      const { token, ...safeSession } = session;
      const body = { session: safeSession };
      const response = mockJson("/api/auth/login", "POST", body);
      response.cookies.set(
        SESSION_COOKIE,
        token!,
        sessionCookieOptions(mockSessionMaxAgeSeconds(session)),
      );
      return response;
    }

    const upstream = await eduFetch("/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, client: "api" }),
    });
    const payload = await parseJsonSafe(upstream);

    if (!upstream.ok) {
      const { code, message } = readErrorMessage(
        upstream.status,
        payload,
        upstream.status === 401
          ? "The email or password was not accepted."
          : "Login failed.",
      );
      return noStore(
        NextResponse.json({ error: { code, message } }, { status: upstream.status }),
      );
    }

    if (!isAuthSession(payload) || typeof payload.token !== "string") {
      return noStore(
        NextResponse.json(
          { error: { code: "bad_gateway", message: "Invalid login response." } },
          { status: 502 },
        ),
      );
    }

    const expiresAt = Date.parse(payload.expiresAt);
    const maxAge = Number.isFinite(expiresAt)
      ? Math.max(60, Math.floor((expiresAt - Date.now()) / 1000))
      : 60 * 60 * 24 * 30;

    const { token, ...safeSession } = payload;
    const response = NextResponse.json({ session: safeSession });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
    return noStore(response);
  } catch (error) {
    if (error instanceof EduApiError) {
      return noStore(
        NextResponse.json(
          { error: { code: error.code, message: error.message } },
          { status: error.status },
        ),
      );
    }
    return noStore(
      NextResponse.json(
        {
          error: {
            code: "unavailable",
            message:
              "The authentication service is unavailable. Check EDU_API_BASE_URL or enable NEWSLETTER_MOCK.",
          },
        },
        { status: 503 },
      ),
    );
  }
}
