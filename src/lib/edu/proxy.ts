import { NextResponse } from "next/server";
import { isNewsletterMockEnabled } from "./config";
import {
  EduApiError,
  eduFetch,
  jsonError,
  noStore,
  parseJsonSafe,
  readErrorMessage,
  readSessionToken,
} from "./server";

export async function requireSessionToken(): Promise<
  { token: string } | NextResponse
> {
  const token = await readSessionToken();
  if (!token) {
    return noStore(
      NextResponse.json(
        { error: { code: "unauthorized", message: "Sign in required." } },
        { status: 401 },
      ),
    );
  }
  return { token };
}

export async function proxyJson(input: {
  path: string;
  method?: string;
  token: string;
  body?: unknown;
  fallbackError: string;
}): Promise<NextResponse> {
  if (isNewsletterMockEnabled()) {
    return jsonError(
      500,
      "mock_miswired",
      "Mock mode is enabled but a real proxy was invoked.",
    );
  }

  try {
    const upstream = await eduFetch(input.path, {
      method: input.method ?? "GET",
      token: input.token,
      ...(input.body !== undefined
        ? {
            headers: { "content-type": "application/json" },
            body: JSON.stringify(input.body),
          }
        : {}),
    });
    const payload = await parseJsonSafe(upstream);
    if (!upstream.ok) {
      const { code, message } = readErrorMessage(
        upstream.status,
        payload,
        input.fallbackError,
      );
      return noStore(
        NextResponse.json({ error: { code, message } }, { status: upstream.status }),
      );
    }
    return noStore(NextResponse.json(payload, { status: upstream.status }));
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
              "edu-service is unavailable. Check EDU_API_BASE_URL or enable NEWSLETTER_MOCK.",
          },
        },
        { status: 503 },
      ),
    );
  }
}

export function parseLimit(raw: string | null, fallback = 25): number {
  const value = Number(raw ?? fallback);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(100, Math.floor(value));
}
