import { randomUUID } from "node:crypto";
import type {
  AuthSession,
  EmailDelivery,
  EmailList,
  NewsletterCampaign,
} from "./schemas";

const MOCK_PREFIX = "mock.";
const MOCK_TTL_MS = 1000 * 60 * 60 * 24 * 30;

type MockClaims = {
  userId: string;
  email: string;
  name: string;
  exp: number;
};

type MockRecipient = {
  email: string;
  name?: string;
};

type MockStore = {
  lists: Map<string, EmailList>;
  recipients: Map<string, Map<string, MockRecipient>>;
  campaigns: Map<string, NewsletterCampaign>;
  deliveries: Map<string, EmailDelivery>;
};

declare global {
  // eslint-disable-next-line no-var
  var __newsletterMockStore: MockStore | undefined;
}

function toBase64Url(value: string): string {
  return Buffer.from(value, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(value: string): string {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  return Buffer.from(padded + pad, "base64").toString("utf8");
}

function displayNameFromEmail(email: string): string {
  const local = email.split("@")[0]?.trim();
  if (!local) return "Admin";
  return local
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 48);
}

function buildSession(claims: MockClaims): AuthSession {
  const expiresAt = new Date(claims.exp).toISOString();
  return {
    token: `${MOCK_PREFIX}${toBase64Url(JSON.stringify(claims))}`,
    expiresAt,
    idleExpiresAt: expiresAt,
    riskLevel: "low",
    reauthenticationRequired: false,
    permissions: ["newsletters:read", "newsletters:manage", "system:read"],
    profile: {
      userId: claims.userId,
      name: claims.name,
      email: claims.email,
      phone: null,
      emailVerified: true,
      phoneVerified: false,
      countryCode: null,
      role: "admin",
      status: "active",
      deletionRequestedAt: null,
      deletionScheduledFor: null,
      profileImageUrl: null,
      profileImageSource: null,
    },
  };
}

export function createMockSession(input: { email: string }): AuthSession {
  const email = input.email.trim().toLowerCase();
  const name = displayNameFromEmail(email);
  const userId = `mock-${toBase64Url(email).slice(0, 16)}`;
  return buildSession({
    userId,
    email,
    name,
    exp: Date.now() + MOCK_TTL_MS,
  });
}

export function parseMockToken(
  token: string | undefined | null,
): AuthSession | null {
  if (!token?.startsWith(MOCK_PREFIX)) return null;
  try {
    const raw = fromBase64Url(token.slice(MOCK_PREFIX.length));
    const claims = JSON.parse(raw) as MockClaims;
    if (
      !claims ||
      typeof claims.userId !== "string" ||
      typeof claims.email !== "string" ||
      typeof claims.name !== "string" ||
      typeof claims.exp !== "number"
    ) {
      return null;
    }
    if (claims.exp <= Date.now()) return null;
    return buildSession(claims);
  } catch {
    return null;
  }
}

export function mockSessionMaxAgeSeconds(session: AuthSession): number {
  const expiresAt = Date.parse(session.expiresAt);
  if (!Number.isFinite(expiresAt)) return 60 * 60 * 24 * 30;
  return Math.max(60, Math.floor((expiresAt - Date.now()) / 1000));
}

function seedStore(): MockStore {
  const listId = "11111111-1111-4111-8111-111111111111";
  const campaignId = "22222222-2222-4222-8222-222222222222";
  const now = new Date();
  const earlier = new Date(now.getTime() - 1000 * 60 * 60 * 26);

  const lists = new Map<string, EmailList>();
  lists.set(listId, {
    id: listId,
    name: "Weekly readers",
    createdBy: "api:mock-admin",
    recipientCount: 2,
    createdAt: earlier.toISOString(),
    updatedAt: earlier.toISOString(),
  });

  const recipients = new Map<string, Map<string, MockRecipient>>();
  recipients.set(
    listId,
    new Map([
      ["avery@example.com", { email: "avery@example.com", name: "Avery" }],
      ["reader@example.com", { email: "reader@example.com" }],
    ]),
  );

  const campaigns = new Map<string, NewsletterCampaign>();
  campaigns.set(campaignId, {
    id: campaignId,
    listId,
    notionPageId: "4229cc6c5104802bbf9ce474da4fd9bd",
    subject: "Hello {{name}}",
    status: "completed",
    recipientCount: 2,
    sentCount: 2,
    skippedCount: 0,
    failedCount: 0,
    createdBy: "api:mock-admin",
    createdAt: earlier.toISOString(),
    completedAt: earlier.toISOString(),
  });

  const deliveryId = "33333333-3333-4333-8333-333333333333";
  const deliveryFailedId = "44444444-4444-4444-8444-444444444444";
  const deliveries = new Map<string, EmailDelivery>();
  deliveries.set(deliveryId, {
    id: deliveryId,
    configurationId: "transactional-smtp",
    recipient: "avery@example.com",
    purpose: "marketing",
    unsubscribeTopic: "newsletter",
    status: "sent",
    failureCode: null,
    createdAt: earlier.toISOString(),
    sentAt: earlier.toISOString(),
  });
  deliveries.set(deliveryFailedId, {
    id: deliveryFailedId,
    configurationId: "transactional-smtp",
    recipient: "reader@example.com",
    purpose: "marketing",
    unsubscribeTopic: "newsletter",
    status: "failed",
    failureCode: "smtp_rejected",
    createdAt: earlier.toISOString(),
    sentAt: null,
  });

  return { lists, recipients, campaigns, deliveries };
}

function getStore(): MockStore {
  if (!globalThis.__newsletterMockStore) {
    globalThis.__newsletterMockStore = seedStore();
  }
  return globalThis.__newsletterMockStore;
}

function normalizeRecipients(input: {
  recipients?: { email: string; name?: string }[];
  emails?: string[];
  pastedEmails?: string;
}): MockRecipient[] {
  const map = new Map<string, MockRecipient>();

  for (const recipient of input.recipients ?? []) {
    const email = recipient.email.trim().toLowerCase();
    if (!email.includes("@") || email.length > 254) continue;
    const name = recipient.name?.trim().slice(0, 120) || undefined;
    const existing = map.get(email);
    if (!existing || (!existing.name && name)) {
      map.set(email, { email, ...(name ? { name } : {}) });
    }
  }

  for (const raw of input.emails ?? []) {
    const email = raw.trim().toLowerCase();
    if (!email.includes("@") || email.length > 254) continue;
    if (!map.has(email)) map.set(email, { email });
  }

  if (input.pastedEmails) {
    for (const raw of input.pastedEmails.split(/[\s,;]+/).filter(Boolean)) {
      const email = raw.trim().toLowerCase();
      if (!email.includes("@") || email.length > 254) continue;
      if (!map.has(email)) map.set(email, { email });
    }
  }

  return [...map.values()];
}

export function mockListEmailLists(input: {
  limit: number;
  cursor?: string;
}): {
  data: EmailList[];
  nextCursor?: string;
} {
  const store = getStore();
  const all = [...store.lists.values()].sort((a, b) =>
    a.createdAt === b.createdAt
      ? b.id.localeCompare(a.id)
      : b.createdAt.localeCompare(a.createdAt),
  );

  let start = 0;
  if (input.cursor) {
    const idx = all.findIndex((row) => row.id === input.cursor);
    start = idx >= 0 ? idx + 1 : 0;
  }

  const slice = all.slice(start, start + input.limit + 1);
  const hasMore = slice.length > input.limit;
  const data = slice.slice(0, input.limit);
  return {
    data,
    ...(hasMore ? { nextCursor: data[data.length - 1]?.id } : {}),
  };
}

export function mockCreateEmailList(input: {
  name: string;
  recipients?: { email: string; name?: string }[];
  emails?: string[];
  pastedEmails?: string;
  actor: string;
}): EmailList {
  const store = getStore();
  const recipients = normalizeRecipients(input);
  if (recipients.length === 0) {
    throw new Error("At least one email address is required.");
  }
  const now = new Date().toISOString();
  const list: EmailList = {
    id: randomUUID(),
    name: input.name.trim(),
    createdBy: input.actor,
    recipientCount: recipients.length,
    createdAt: now,
    updatedAt: now,
  };
  store.lists.set(list.id, list);
  store.recipients.set(
    list.id,
    new Map(recipients.map((recipient) => [recipient.email, recipient])),
  );
  return list;
}

export function mockAddRecipients(input: {
  listId: string;
  recipients?: { email: string; name?: string }[];
  emails?: string[];
  pastedEmails?: string;
}): { data: EmailList; added: number } | null {
  const store = getStore();
  const list = store.lists.get(input.listId);
  if (!list) return null;

  const existing =
    store.recipients.get(input.listId) ?? new Map<string, MockRecipient>();
  const incoming = normalizeRecipients(input);
  let added = 0;
  for (const recipient of incoming) {
    if (existing.has(recipient.email)) {
      const current = existing.get(recipient.email)!;
      if (!current.name && recipient.name) {
        existing.set(recipient.email, recipient);
      }
      continue;
    }
    existing.set(recipient.email, recipient);
    added += 1;
  }
  store.recipients.set(input.listId, existing);
  const updated: EmailList = {
    ...list,
    recipientCount: existing.size,
    updatedAt: new Date().toISOString(),
  };
  store.lists.set(list.id, updated);
  return { data: updated, added };
}

export function mockSendNewsletter(input: {
  listId: string;
  notionPageId: string;
  subject?: string;
  actor: string;
}): NewsletterCampaign | null {
  const store = getStore();
  const list = store.lists.get(input.listId);
  if (!list) return null;

  const recipients = store.recipients.get(input.listId) ?? new Map();
  const recipientCount = recipients.size;
  const skippedCount = Math.min(1, recipientCount);
  const failedCount = 0;
  const sentCount = Math.max(0, recipientCount - skippedCount - failedCount);
  const now = new Date().toISOString();

  const campaign: NewsletterCampaign = {
    id: randomUUID(),
    listId: input.listId,
    notionPageId: input.notionPageId,
    subject: input.subject?.trim() || "Mock newsletter for {{name}}",
    status: "completed",
    recipientCount,
    sentCount,
    skippedCount,
    failedCount,
    createdBy: input.actor,
    createdAt: now,
    completedAt: now,
  };
  store.campaigns.set(campaign.id, campaign);
  return campaign;
}

export function mockListCampaigns(input: {
  limit: number;
  cursor?: string;
}): {
  data: NewsletterCampaign[];
  nextCursor?: string;
} {
  const store = getStore();
  const all = [...store.campaigns.values()].sort((a, b) =>
    a.createdAt === b.createdAt
      ? b.id.localeCompare(a.id)
      : b.createdAt.localeCompare(a.createdAt),
  );

  let start = 0;
  if (input.cursor) {
    const idx = all.findIndex((row) => row.id === input.cursor);
    start = idx >= 0 ? idx + 1 : 0;
  }

  const slice = all.slice(start, start + input.limit + 1);
  const hasMore = slice.length > input.limit;
  const data = slice.slice(0, input.limit);
  return {
    data,
    ...(hasMore ? { nextCursor: data[data.length - 1]?.id } : {}),
  };
}

export function mockGetCampaign(id: string): NewsletterCampaign | null {
  return getStore().campaigns.get(id) ?? null;
}

export function mockListEmailDeliveries(input: {
  limit: number;
  cursor?: string;
  configurationId?: string;
  recipient?: string;
  purpose?: "transactional" | "marketing" | "alert";
  status?: "reserved" | "sent" | "failed";
}): {
  data: EmailDelivery[];
  nextCursor?: string;
} {
  const store = getStore();
  let all = [...store.deliveries.values()].sort((a, b) =>
    a.createdAt === b.createdAt
      ? b.id.localeCompare(a.id)
      : b.createdAt.localeCompare(a.createdAt),
  );

  if (input.configurationId) {
    all = all.filter((row) => row.configurationId === input.configurationId);
  }
  if (input.recipient) {
    all = all.filter(
      (row) => row.recipient.toLowerCase() === input.recipient!.toLowerCase(),
    );
  }
  if (input.purpose) {
    all = all.filter((row) => row.purpose === input.purpose);
  }
  if (input.status) {
    all = all.filter((row) => row.status === input.status);
  }

  let start = 0;
  if (input.cursor) {
    const idx = all.findIndex((row) => row.id === input.cursor);
    start = idx >= 0 ? idx + 1 : 0;
  }

  const slice = all.slice(start, start + input.limit + 1);
  const hasMore = slice.length > input.limit;
  const data = slice.slice(0, input.limit);
  return {
    data,
    ...(hasMore ? { nextCursor: data[data.length - 1]?.id } : {}),
  };
}
