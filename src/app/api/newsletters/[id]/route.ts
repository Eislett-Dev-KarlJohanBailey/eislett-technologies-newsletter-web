import { NextResponse } from "next/server";
import { isNewsletterMockEnabled } from "@/lib/edu/config";
import { mockGetCampaign } from "@/lib/edu/mock";
import { proxyJson, requireSessionToken } from "@/lib/edu/proxy";
import { mockJson, noStore } from "@/lib/edu/server";

/** Assumed detail endpoint — typed and mocked now; real edu-service support comes later. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSessionToken();
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;

  if (isNewsletterMockEnabled()) {
    const campaign = mockGetCampaign(id);
    if (!campaign) {
      return noStore(
        NextResponse.json(
          {
            error: {
              code: "NOT_FOUND",
              message: "Newsletter campaign not found",
            },
          },
          { status: 404 },
        ),
      );
    }
    return mockJson(`/api/newsletters/${id}`, "GET", campaign);
  }

  return proxyJson({
    path: `/admin/newsletters/${id}`,
    token: auth.token,
    fallbackError: "Unable to load campaign.",
  });
}
