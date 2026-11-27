export const SESSION_COOKIE = "newsletter_session";

export function isNewsletterMockEnabled(): boolean {
  // Dynamic lookup so Next does not freeze the value at build time.
  const value = process.env["NEWSLETTER_MOCK"]?.trim().toLowerCase();
  return value === "true" || value === "1";
}

export function getEduApiBaseUrl(): string {
  const raw =
    process.env["EDU_API_BASE_URL"]?.trim() || "http://127.0.0.1:3001";
  return raw.replace(/\/$/, "");
}

export function eduApiHeaders(
  extra?: HeadersInit,
  token?: string | null,
): Headers {
  const headers = new Headers(extra);
  headers.set("accept", "application/json");
  headers.set("x-client-platform", "browser");
  headers.set("ngrok-skip-browser-warning", "1");
  headers.set("skip_zrok_interstitial", "1");
  if (token) {
    headers.set("authorization", `Bearer ${token}`);
  }
  return headers;
}

export function sessionCookieSecure(): boolean {
  const override = process.env["EDU_SESSION_COOKIE_SECURE"];
  if (override === "true") return true;
  if (override === "false") return false;
  return process.env.NODE_ENV === "production";
}
