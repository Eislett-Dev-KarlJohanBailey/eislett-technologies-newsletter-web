import { NextResponse } from "next/server";
import { isNewsletterMockEnabled } from "@/lib/edu/config";
import {
  mockCreateEmailList,
  mockListEmailLists,
  parseMockToken,
} from "@/lib/edu/mock";
import { parseLimit, proxyJson, requireSessionToken } from "@/lib/edu/proxy";
import { noStore } from "@/lib/edu/server";

export async function GET(request: Request) {
  const auth = await requireSessionToken();
  if (auth instanceof NextResponse) return auth;

  const url = new URL(request.url);
  const limit = parseLimit(url.searchParams.get("limit"));
  const cursor = url.searchParams.get("cursor") ?? undefined;

  if (isNewsletterMockEnabled()) {
    const page = mockListEmailLists({ limit, cursor });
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
    path: `/admin/email-lists?${query.toString()}`,
    token: auth.token,
    fallbackError: "Unable to load email lists.",
  });
}

export async function POST(request: Request) {
  const auth = await requireSessionToken();
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json()) as {
    name?: string;
    emails?: string[];
    pastedEmails?: string;
  };
  const name = body.name?.trim() ?? "";
  if (!name) {
    return noStore(
      NextResponse.json(
        { error: { code: "validation", message: "List name is required." } },
        { status: 400 },
      ),
    );
  }
  if (!body.emails?.length && !body.pastedEmails?.trim()) {
    return noStore(
      NextResponse.json(
        {
          error: {
            code: "validation",
            message: "Provide emails or pastedEmails.",
          },
        },
        { status: 400 },
      ),
    );
  }

  if (isNewsletterMockEnabled()) {
    const session = parseMockToken(auth.token);
    try {
      const list = mockCreateEmailList({
        name,
        emails: body.emails,
        pastedEmails: body.pastedEmails,
        actor: `api:${session?.profile.userId ?? "mock-admin"}`,
      });
      return noStore(NextResponse.json(list, { status: 201 }));
    } catch (error) {
      return noStore(
        NextResponse.json(
          {
            error: {
              code: "validation",
              message:
                error instanceof Error
                  ? error.message
                  : "Unable to create list.",
            },
          },
          { status: 400 },
        ),
      );
    }
  }

  return proxyJson({
    path: "/admin/email-lists",
    method: "POST",
    token: auth.token,
    body: {
      name,
      ...(body.emails ? { emails: body.emails } : {}),
      ...(body.pastedEmails ? { pastedEmails: body.pastedEmails } : {}),
    },
    fallbackError: "Unable to create email list.",
  });
}
