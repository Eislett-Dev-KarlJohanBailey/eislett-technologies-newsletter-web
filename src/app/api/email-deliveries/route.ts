import { NextResponse } from "next/server";
import { isNewsletterMockEnabled } from "@/lib/edu/config";
import { mockListEmailDeliveries } from "@/lib/edu/mock";
import { parseLimit, proxyJson, requireSessionToken } from "@/lib/edu/proxy";
import { mockJson } from "@/lib/edu/server";

export async function GET(request: Request) {
  const auth = await requireSessionToken();
  if (auth instanceof NextResponse) return auth;

  const url = new URL(request.url);
  const limit = parseLimit(url.searchParams.get("limit"));
  const cursor = url.searchParams.get("cursor") ?? undefined;
  const configurationId =
    url.searchParams.get("configurationId") ?? undefined;
  const recipient = url.searchParams.get("recipient") ?? undefined;
  const purpose = url.searchParams.get("purpose") as
    | "transactional"
    | "marketing"
    | "alert"
    | null;
  const status = url.searchParams.get("status") as
    | "reserved"
    | "sent"
    | "failed"
    | null;

  if (isNewsletterMockEnabled()) {
    const page = mockListEmailDeliveries({
      limit,
      cursor,
      configurationId,
      recipient,
      ...(purpose ? { purpose } : {}),
      ...(status ? { status } : {}),
    });
    return mockJson("/api/email-deliveries", "GET", {
      data: page.data,
      pagination: {
        limit,
        ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
      },
      links: {
        self: url.pathname + url.search,
        ...(page.nextCursor
          ? {
              next: `${url.pathname}?limit=${limit}&cursor=${encodeURIComponent(page.nextCursor)}`,
            }
          : {}),
      },
    });
  }

  const query = new URLSearchParams({ limit: String(limit) });
  if (cursor) query.set("cursor", cursor);
  if (configurationId) query.set("configurationId", configurationId);
  if (recipient) query.set("recipient", recipient);
  if (purpose) query.set("purpose", purpose);
  if (status) query.set("status", status);

  return proxyJson({
    path: `/admin/email-deliveries?${query.toString()}`,
    token: auth.token,
    fallbackError: "Unable to load email delivery logs.",
  });
}
