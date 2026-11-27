import { NextResponse } from "next/server";
import { isNewsletterMockEnabled } from "@/lib/edu/config";
import { parseMockToken } from "@/lib/edu/mock";
import {
  EduApiError,
  eduFetch,
  isAuthSession,
  mockJson,
  noStore,
  parseJsonSafe,
  readErrorMessage,
  readSessionToken,
} from "@/lib/edu/server";

export async function GET() {
  const token = await readSessionToken();
  if (!token) {
    return noStore(
      NextResponse.json(
        { error: { code: "unauthorized", message: "Sign in required." } },
        { status: 401 },
      ),
    );
  }

  if (isNewsletterMockEnabled()) {
    const session = parseMockToken(token);
    if (!session) {
      return noStore(
        NextResponse.json(
          { error: { code: "unauthorized", message: "Sign in required." } },
          { status: 401 },
        ),
      );
    }
    const { token: _token, ...safeSession } = session;
    return mockJson("/api/auth/me", "GET", { session: safeSession });
  }

  try {
    const upstream = await eduFetch("/auth/me", { token });
    const payload = await parseJsonSafe(upstream);
    if (!upstream.ok) {
      const { code, message } = readErrorMessage(
        upstream.status,
        payload,
        "Unable to load session.",
      );
      return noStore(
        NextResponse.json({ error: { code, message } }, { status: upstream.status }),
      );
    }
    if (!isAuthSession(payload)) {
      return noStore(
        NextResponse.json(
          { error: { code: "bad_gateway", message: "Invalid session response." } },
          { status: 502 },
        ),
      );
    }
    const { token: _token, ...safeSession } = payload;
    return noStore(NextResponse.json({ session: safeSession }));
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
            message: "edu-service is unavailable.",
          },
        },
        { status: 503 },
      ),
    );
  }
}
