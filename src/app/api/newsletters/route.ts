import { NextResponse } from "next/server";
import { isNewsletterMockEnabled } from "@/lib/edu/config";
import {
  mockListCampaigns,
  mockSendNewsletter,
  parseMockToken,
} from "@/lib/edu/mock";
import { parseLimit, proxyJson, requireSessionToken } from "@/lib/edu/proxy";
import { noStore } from "@/lib/edu/server";

/** Assumed history endpoint — typed and mocked now; real edu-service support comes later. */
export async function GET(request: Request) {
  const auth = await requireSessionToken();
  if (auth instanceof NextResponse) return auth;

  const url = new URL(request.url);
  const limit = parseLimit(url.searchParams.get("limit"));
  const cursor = url.searchParams.get("cursor") ?? undefined;

  if (isNewsletterMockEnabled()) {
    const page = mockListCampaigns({ limit, cursor });
    return noStore(
      NextResponse.json({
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
      }),
    );
  }

  const query = new URLSearchParams({ limit: String(limit) });
  if (cursor) query.set("cursor", cursor);
  return proxyJson({
    path: `/admin/newsletters?${query.toString()}`,
    token: auth.token,
    fallbackError: "Unable to load newsletter campaigns.",
  });
}

export async function POST(request: Request) {
  const auth = await requireSessionToken();
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json()) as {
    listId?: string;
    notionPageId?: string;
    subject?: string;
  };

  if (!body.listId || !body.notionPageId) {
    return noStore(
      NextResponse.json(
        {
          error: {
            code: "validation",
            message: "listId and notionPageId are required.",
          },
        },
        { status: 400 },
      ),
    );
  }

  if (isNewsletterMockEnabled()) {
    const session = parseMockToken(auth.token);
    const campaign = mockSendNewsletter({
      listId: body.listId,
      notionPageId: body.notionPageId,
      subject: body.subject,
      actor: `api:${session?.profile.userId ?? "mock-admin"}`,
    });
    if (!campaign) {
      return noStore(
        NextResponse.json(
          {
            error: {
              code: "NOT_FOUND",
              message: "Newsletter email list not found",
            },
          },
          { status: 404 },
        ),
      );
    }
    return noStore(NextResponse.json(campaign, { status: 201 }));
  }

  return proxyJson({
    path: "/admin/newsletters",
    method: "POST",
    token: auth.token,
    body: {
      listId: body.listId,
      notionPageId: body.notionPageId,
      ...(body.subject ? { subject: body.subject } : {}),
    },
    fallbackError: "Unable to send newsletter.",
  });
}
