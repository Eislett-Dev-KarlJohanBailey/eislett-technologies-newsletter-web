import { z } from "zod";

export const authProfileSchema = z.object({
  userId: z.string(),
  name: z.string(),
  email: z.string(),
  phone: z.string().nullable().optional(),
  emailVerified: z.boolean().optional(),
  phoneVerified: z.boolean().optional(),
  countryCode: z.string().nullable().optional(),
  role: z.string().optional(),
  status: z.string().optional(),
  deletionRequestedAt: z.string().nullable().optional(),
  deletionScheduledFor: z.string().nullable().optional(),
  profileImageUrl: z.string().nullable().optional(),
  profileImageSource: z.string().nullable().optional(),
});

export const authSessionSchema = z.object({
  token: z.string().optional(),
  expiresAt: z.string(),
  idleExpiresAt: z.string(),
  riskLevel: z.string().optional(),
  reauthenticationRequired: z.boolean().optional(),
  permissions: z.array(z.string()),
  profile: authProfileSchema,
});

export type AuthSession = z.infer<typeof authSessionSchema>;
export type AuthProfile = z.infer<typeof authProfileSchema>;

export const emailListSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  createdBy: z.string(),
  recipientCount: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type EmailList = z.infer<typeof emailListSchema>;

export const campaignSchema = z.object({
  id: z.string().uuid(),
  listId: z.string().uuid(),
  notionPageId: z.string(),
  subject: z.string(),
  status: z.enum(["sending", "completed"]),
  recipientCount: z.number().int().nonnegative(),
  sentCount: z.number().int().nonnegative(),
  skippedCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  createdBy: z.string(),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
});

export type NewsletterCampaign = z.infer<typeof campaignSchema>;

export const pageLinksSchema = z.object({
  self: z.string(),
  next: z.string().optional(),
});

export const paginationSchema = z.object({
  limit: z.number().int().positive(),
  nextCursor: z.string().optional(),
});

export const emailListPageSchema = z.object({
  data: z.array(emailListSchema),
  pagination: paginationSchema,
  links: pageLinksSchema,
});

export const campaignPageSchema = z.object({
  data: z.array(campaignSchema),
  pagination: paginationSchema,
  links: pageLinksSchema,
});

export const emailDeliverySchema = z.object({
  id: z.string().uuid(),
  configurationId: z.string(),
  recipient: z.string().email(),
  purpose: z.enum(["transactional", "marketing", "alert"]),
  unsubscribeTopic: z.string().nullable(),
  status: z.enum(["reserved", "sent", "failed"]),
  failureCode: z.string().nullable(),
  createdAt: z.string(),
  sentAt: z.string().nullable(),
});

export type EmailDelivery = z.infer<typeof emailDeliverySchema>;

export const emailDeliveryPageSchema = z.object({
  data: z.array(emailDeliverySchema),
  pagination: paginationSchema,
  links: pageLinksSchema,
});

export const addRecipientsResponseSchema = z.object({
  data: emailListSchema,
  added: z.number().int().nonnegative(),
});

export function hasNewsletterAccess(permissions: readonly string[]): boolean {
  return (
    permissions.includes("newsletters:read") ||
    permissions.includes("newsletters:manage")
  );
}

export function canManageNewsletters(permissions: readonly string[]): boolean {
  return permissions.includes("newsletters:manage");
}

export function canReadEmailDeliveries(
  permissions: readonly string[],
): boolean {
  return permissions.includes("system:read");
}
