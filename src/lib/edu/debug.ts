import { getEduApiBaseUrl } from "./config";

/** Toggle with `EDU_API_DEBUG=true` in `.env.local` (restart Next). */
export function isEduApiDebugEnabled(): boolean {
  const raw = process.env["EDU_API_DEBUG"]?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

export function eduApiDebugUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return new URL(normalized, `${getEduApiBaseUrl()}/`).toString();
}

export function eduApiDebugPayload(body: BodyInit | null | undefined): unknown {
  if (body == null) return null;
  if (typeof body === "string") {
    try {
      return JSON.parse(body) as unknown;
    } catch {
      return body.length > 4_000 ? `${body.slice(0, 4_000)}…` : body;
    }
  }
  if (body instanceof URLSearchParams) return body.toString();
  if (typeof Blob !== "undefined" && body instanceof Blob) {
    return { type: "Blob", size: body.size };
  }
  if (body instanceof ArrayBuffer) {
    return { type: "ArrayBuffer", byteLength: body.byteLength };
  }
  return { type: typeof body };
}

export async function eduApiDebugResponseBody(
  response: Response,
): Promise<unknown> {
  try {
    const text = await response.clone().text();
    if (!text) return null;
    const clipped = text.length > 16_384 ? `${text.slice(0, 16_384)}…` : text;
    try {
      return JSON.parse(clipped) as unknown;
    } catch {
      return clipped;
    }
  } catch (error) {
    return {
      unreadable:
        error instanceof Error ? error.message : "Could not read body",
    };
  }
}

export function eduApiDebugLog(
  phase: "request" | "response" | "error" | "mock",
  data: Record<string, unknown>,
): void {
  if (!isEduApiDebugEnabled()) return;
  console.log(`[newsletter-api] ${phase}`, data);
}
