import { NextResponse } from "next/server";
import { isNewsletterMockEnabled } from "@/lib/edu/config";
import { mockAddRecipients } from "@/lib/edu/mock";
import { proxyJson, requireSessionToken } from "@/lib/edu/proxy";
import { noStore } from "@/lib/edu/server";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSessionToken();
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const body = (await request.json()) as {
    emails?: string[];
    pastedEmails?: string;
  };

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
    const result = mockAddRecipients({
      listId: id,
      emails: body.emails,
      pastedEmails: body.pastedEmails,
    });
    if (!result) {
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
    return noStore(NextResponse.json(result));
  }

  return proxyJson({
    path: `/admin/email-lists/${id}/recipients`,
    method: "POST",
    token: auth.token,
    body: {
      ...(body.emails ? { emails: body.emails } : {}),
      ...(body.pastedEmails ? { pastedEmails: body.pastedEmails } : {}),
    },
    fallbackError: "Unable to add recipients.",
  });
}
