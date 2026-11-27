# Eislett Newsletters

Admin console for Eislett Technologies newsletter lists, Notion campaign sends, and delivery logs.

## Setup

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

## Mock vs real API

| Env | Behavior |
| --- | --- |
| `NEWSLETTER_MOCK=true` | All BFF routes use in-memory mocks. Login accepts any email/password. |
| `NEWSLETTER_MOCK=false` | BFF proxies to `EDU_API_BASE_URL` with a bearer session cookie. |
| `EDU_API_DEBUG=true` | Log request/response bodies to the Next server console (`[newsletter-api]`). |

`.env.example` documents `NEWSLETTER_MOCK`, `EDU_API_BASE_URL`, `EDU_SESSION_COOKIE_SECURE` (set `false` for local `http://127.0.0.1`), and `EDU_API_DEBUG`. Restart Next after changing env flags.

## Features

- **Login** — cookie BFF session; requires `newsletters:read` or `newsletters:manage`
- **Emails** — create lists or append recipients via CSV/paste, including optional names for Notion `{{name}}` personalization (`recipients: [{ email, name? }]`)
- **Send** — dispatch a Notion page ID to a saved list
- **Logs** — email delivery logs from `GET /admin/email-deliveries` (requires `system:read`)

Notion rendering, personalization, image embedding, and file/PDF attachments happen in edu-service — not in this UI.

Assumed history endpoints are typed and mocked on the frontend. When mock is off, the BFF calls those upstream paths as they become available in edu-service.

## Scripts

```bash
pnpm dev
pnpm build
pnpm start
pnpm lint
pnpm typecheck
```
