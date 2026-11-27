import {
  authSessionSchema,
  addRecipientsResponseSchema,
  campaignPageSchema,
  campaignSchema,
  emailDeliveryPageSchema,
  emailListPageSchema,
  emailListSchema,
  type AuthSession,
  type EmailDelivery,
  type EmailList,
  type NewsletterCampaign,
} from "@/lib/edu/schemas";

export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

async function requestJson<T>(
  input: string,
  init: RequestInit | undefined,
  parse: (value: unknown) => T,
): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: {
      accept: "application/json",
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...init?.headers,
    },
    cache: "no-store",
  });

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const errorBody = body as {
      error?: { code?: string; message?: string };
    } | null;
    throw new ApiClientError(
      response.status,
      errorBody?.error?.code ?? `http_${response.status}`,
      errorBody?.error?.message ?? "Request failed.",
    );
  }

  return parse(body);
}

export async function loginRequest(input: {
  email: string;
  password: string;
}): Promise<AuthSession> {
  return requestJson(
    "/api/auth/login",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    (body) => {
      const parsed = authSessionSchema.safeParse(
        (body as { session?: unknown })?.session,
      );
      if (!parsed.success) {
        throw new ApiClientError(500, "invalid_session", "Unexpected login response.");
      }
      return parsed.data;
    },
  );
}

export async function logoutRequest(): Promise<void> {
  await requestJson("/api/auth/logout", { method: "POST" }, () => undefined);
}

export async function meRequest(): Promise<AuthSession> {
  return requestJson("/api/auth/me", undefined, (body) => {
    const parsed = authSessionSchema.safeParse(
      (body as { session?: unknown })?.session,
    );
    if (!parsed.success) {
      throw new ApiClientError(500, "invalid_session", "Unexpected session response.");
    }
    return parsed.data;
  });
}

export async function listEmailListsRequest(input?: {
  limit?: number;
  cursor?: string;
}): Promise<{
  data: EmailList[];
  nextCursor?: string;
}> {
  const query = new URLSearchParams();
  if (input?.limit) query.set("limit", String(input.limit));
  if (input?.cursor) query.set("cursor", input.cursor);
  const suffix = query.toString() ? `?${query}` : "";
  return requestJson(`/api/email-lists${suffix}`, undefined, (body) => {
    const parsed = emailListPageSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiClientError(500, "invalid_shape", "Unexpected lists response.");
    }
    return {
      data: parsed.data.data,
      ...(parsed.data.pagination.nextCursor
        ? { nextCursor: parsed.data.pagination.nextCursor }
        : {}),
    };
  });
}

export async function createEmailListRequest(input: {
  name: string;
  recipients?: { email: string; name?: string }[];
  emails?: string[];
  pastedEmails?: string;
}): Promise<EmailList> {
  return requestJson(
    "/api/email-lists",
    { method: "POST", body: JSON.stringify(input) },
    (body) => {
      const parsed = emailListSchema.safeParse(body);
      if (!parsed.success) {
        throw new ApiClientError(500, "invalid_shape", "Unexpected create response.");
      }
      return parsed.data;
    },
  );
}

export async function addRecipientsRequest(input: {
  listId: string;
  recipients?: { email: string; name?: string }[];
  emails?: string[];
  pastedEmails?: string;
}): Promise<{ data: EmailList; added: number }> {
  return requestJson(
    `/api/email-lists/${input.listId}/recipients`,
    {
      method: "POST",
      body: JSON.stringify({
        recipients: input.recipients,
        emails: input.emails,
        pastedEmails: input.pastedEmails,
      }),
    },
    (body) => {
      const parsed = addRecipientsResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new ApiClientError(500, "invalid_shape", "Unexpected recipients response.");
      }
      return parsed.data;
    },
  );
}

export async function sendNewsletterRequest(input: {
  listId: string;
  notionPageId: string;
  subject?: string;
}): Promise<NewsletterCampaign> {
  return requestJson(
    "/api/newsletters",
    { method: "POST", body: JSON.stringify(input) },
    (body) => {
      const parsed = campaignSchema.safeParse(body);
      if (!parsed.success) {
        throw new ApiClientError(500, "invalid_shape", "Unexpected send response.");
      }
      return parsed.data;
    },
  );
}

export async function listCampaignsRequest(input?: {
  limit?: number;
  cursor?: string;
}): Promise<{
  data: NewsletterCampaign[];
  nextCursor?: string;
}> {
  const query = new URLSearchParams();
  if (input?.limit) query.set("limit", String(input.limit));
  if (input?.cursor) query.set("cursor", input.cursor);
  const suffix = query.toString() ? `?${query}` : "";
  return requestJson(`/api/newsletters${suffix}`, undefined, (body) => {
    const parsed = campaignPageSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiClientError(500, "invalid_shape", "Unexpected campaigns response.");
    }
    return {
      data: parsed.data.data,
      ...(parsed.data.pagination.nextCursor
        ? { nextCursor: parsed.data.pagination.nextCursor }
        : {}),
    };
  });
}

export async function getCampaignRequest(
  id: string,
): Promise<NewsletterCampaign> {
  return requestJson(`/api/newsletters/${id}`, undefined, (body) => {
    const parsed = campaignSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiClientError(500, "invalid_shape", "Unexpected campaign response.");
    }
    return parsed.data;
  });
}

export async function listEmailDeliveriesRequest(input?: {
  limit?: number;
  cursor?: string;
  configurationId?: string;
  recipient?: string;
  purpose?: "transactional" | "marketing" | "alert";
  status?: "reserved" | "sent" | "failed";
}): Promise<{
  data: EmailDelivery[];
  nextCursor?: string;
}> {
  const query = new URLSearchParams();
  if (input?.limit) query.set("limit", String(input.limit));
  if (input?.cursor) query.set("cursor", input.cursor);
  if (input?.configurationId) {
    query.set("configurationId", input.configurationId);
  }
  if (input?.recipient) query.set("recipient", input.recipient);
  if (input?.purpose) query.set("purpose", input.purpose);
  if (input?.status) query.set("status", input.status);
  const suffix = query.toString() ? `?${query}` : "";
  return requestJson(`/api/email-deliveries${suffix}`, undefined, (body) => {
    const parsed = emailDeliveryPageSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiClientError(
        500,
        "invalid_shape",
        "Unexpected email deliveries response.",
      );
    }
    return {
      data: parsed.data.data,
      ...(parsed.data.pagination.nextCursor
        ? { nextCursor: parsed.data.pagination.nextCursor }
        : {}),
    };
  });
}
