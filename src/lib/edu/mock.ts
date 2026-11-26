import { randomUUID } from "node:crypto";
import type {
  AuthSession,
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

type MockStore = {
  lists: Map<string, EmailList>;
  recipients: Map<string, Set<string>>;
  campaigns: Map<string, NewsletterCampaign>;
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
    permissions: ["newsletters:read", "newsletters:manage"],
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
    name: "Product updates",
    createdBy: "api:mock-admin",
    recipientCount: 3,
    createdAt: earlier.toISOString(),
    updatedAt: earlier.toISOString(),
  });

  const recipients = new Map<string, Set<string>>();
  recipients.set(
    listId,
    new Set([
      "alex@example.com",
      "blair@example.com",
      "casey@example.com",
    ]),
  );

  const campaigns = new Map<string, NewsletterCampaign>();
  campaigns.set(campaignId, {
    id: campaignId,
    listId,
    notionPageId: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    subject: "November product notes",
    status: "completed",
    recipientCount: 3,
    sentCount: 2,
    skippedCount: 1,
    failedCount: 0,
    createdBy: "api:mock-admin",
    createdAt: earlier.toISOString(),
    completedAt: earlier.toISOString(),
  });

  return { lists, recipients, campaigns };
}

function getStore(): MockStore {
  if (!globalThis.__newsletterMockStore) {
    globalThis.__newsletterMockStore = seedStore();
  }
  return globalThis.__newsletterMockStore;
}

function normalizeEmails(input: {
  emails?: string[];
  pastedEmails?: string;
}): string[] {
  const collected: string[] = [];
  if (input.emails) collected.push(...input.emails);
  if (input.pastedEmails) {
    collected.push(
      ...input.pastedEmails.split(/[\s,;]+/).filter(Boolean),
    );
  }
  const unique = new Set<string>();
  for (const raw of collected) {
    const email = raw.trim().toLowerCase();
    if (!email || !email.includes("@") || email.length > 254) continue;
    unique.add(email);
  }
  return [...unique];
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
  emails?: string[];
  pastedEmails?: string;
  actor: string;
}): EmailList {
  const store = getStore();
  const emails = normalizeEmails(input);
  if (emails.length === 0) {
    throw new Error("At least one email address is required.");
  }
  const now = new Date().toISOString();
  const list: EmailList = {
    id: randomUUID(),
    name: input.name.trim(),
    createdBy: input.actor,
    recipientCount: emails.length,
    createdAt: now,
    updatedAt: now,
  };
  store.lists.set(list.id, list);
  store.recipients.set(list.id, new Set(emails));
  return list;
}

export function mockAddRecipients(input: {
  listId: string;
  emails?: string[];
  pastedEmails?: string;
}): { data: EmailList; added: number } | null {
  const store = getStore();
  const list = store.lists.get(input.listId);
  if (!list) return null;

  const existing = store.recipients.get(input.listId) ?? new Set<string>();
  const incoming = normalizeEmails(input);
  let added = 0;
  for (const email of incoming) {
    if (existing.has(email)) continue;
    existing.add(email);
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

  const recipients = store.recipients.get(input.listId) ?? new Set();
  const recipientCount = recipients.size;
  const skippedCount = Math.min(1, recipientCount);
  const failedCount = 0;
  const sentCount = Math.max(0, recipientCount - skippedCount - failedCount);
  const now = new Date().toISOString();

  const campaign: NewsletterCampaign = {
    id: randomUUID(),
    listId: input.listId,
    notionPageId: input.notionPageId,
    subject: input.subject?.trim() || "Mock newsletter",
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
