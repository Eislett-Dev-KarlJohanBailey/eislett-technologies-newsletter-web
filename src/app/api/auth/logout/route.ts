import { NextResponse } from "next/server";
import { isNewsletterMockEnabled } from "@/lib/edu/config";
import {
  eduFetch,
  noStore,
  readSessionToken,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/edu/server";

export async function POST() {
  const token = await readSessionToken();

  if (!isNewsletterMockEnabled() && token) {
    try {
      await eduFetch("/auth/logout", {
        method: "POST",
        token,
      });
    } catch {
      // Always clear the local cookie even if upstream logout fails.
    }
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", sessionCookieOptions(0));
  return noStore(response);
}
