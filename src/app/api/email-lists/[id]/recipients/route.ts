import { NextResponse } from "next/server";
import { isNewsletterMockEnabled } from "@/lib/edu/config";
import { mockAddRecipients } from "@/lib/edu/mock";
import { proxyJson, requireSessionToken } from "@/lib/edu/proxy";
import { mockJson, noStore } from "@/lib/edu/server";

type RecipientBody = { email: string; name?: string };

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSessionToken();
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const body = (await request.json()) as {
    recipients?: RecipientBody[];
    emails?: string[];
    pastedEmails?: string;
  };

  if (
    !body.recipients?.length &&
    !body.emails?.length &&
    !body.pastedEmails?.trim()
  ) {
    return noStore(
      NextResponse.json(
        {
          error: {
            code: "validation",
            message: "Provide recipients, emails, or pastedEmails.",
          },
        },
        { status: 400 },
      ),
    );
  }

  if (isNewsletterMockEnabled()) {
    const result = mockAddRecipients({
      listId: id,
      recipients: body.recipients,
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
    return mockJson(`/api/email-lists/${id}/recipients`, "POST", result);
  }

  return proxyJson({
    path: `/admin/email-lists/${id}/recipients`,
    method: "POST",
    token: auth.token,
    body: {
      ...(body.recipients ? { recipients: body.recipients } : {}),
      ...(body.emails ? { emails: body.emails } : {}),
      ...(body.pastedEmails ? { pastedEmails: body.pastedEmails } : {}),
    },
    fallbackError: "Unable to add recipients.",
  });
}
