"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  ApiClientError,
  listEmailListsRequest,
  sendNewsletterRequest,
} from "@/lib/api/client";
import { useSession } from "@/lib/auth/session-context";
import type { EmailList, NewsletterCampaign } from "@/lib/edu/schemas";
import { formatDateTime } from "@/lib/format";

const NOTION_PAGE_RE =
  /^(?:[0-9a-fA-F]{32}|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;

export default function SendPage() {
  const { canManage } = useSession();
  const [lists, setLists] = useState<EmailList[]>([]);
  const [listId, setListId] = useState("");
  const [notionPageId, setNotionPageId] = useState("");
  const [subject, setSubject] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<NewsletterCampaign | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const page = await listEmailListsRequest({ limit: 50 });
        setLists(page.data);
        if (page.data[0]) setListId(page.data[0].id);
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Unable to load email lists.",
        );
      }
    })();
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setResult(null);

    if (!canManage) {
      setError("This account cannot send newsletters.");
      return;
    }
    if (!listId) {
      setError("Choose a recipient list.");
      return;
    }
    if (!NOTION_PAGE_RE.test(notionPageId.trim())) {
      setError("Enter a valid Notion page ID.");
      return;
    }

    setPending(true);
    try {
      const campaign = await sendNewsletterRequest({
        listId,
        notionPageId: notionPageId.trim(),
        ...(subject.trim() ? { subject: subject.trim() } : {}),
      });
      setResult(campaign);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to send newsletter.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h2 className="font-[family-name:var(--font-display)] text-3xl text-ink">
        Send newsletter
      </h2>
      <p className="mt-2 text-muted">
        Dispatch a shared Notion page to every address on a saved list. The API
        personalizes{" "}
        <code className="rounded bg-mist px-1.5 py-0.5 text-sm">
          {"{{name}}"}
        </code>
        , embeds images, and attaches file/PDF blocks.
      </p>

      <form className="panel mt-8 space-y-5 p-6 md:p-7" onSubmit={onSubmit}>
        <label className="block space-y-2">
          <span className="text-sm font-medium">Recipient list</span>
          <select
            className="field"
            value={listId}
            onChange={(event) => setListId(event.target.value)}
            required
          >
            <option value="" disabled>
              Select a list
            </option>
            {lists.map((list) => (
              <option key={list.id} value={list.id}>
                {list.name} ({list.recipientCount})
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-2">
          <span className="text-sm font-medium">Notion page ID</span>
          <input
            className="field font-mono text-sm"
            value={notionPageId}
            onChange={(event) => setNotionPageId(event.target.value)}
            placeholder="32-character page id"
            required
          />
          <span className="text-xs text-muted">
            Page must be shared with the Notion integration behind{" "}
            <code>EDU_NOTION_TOKEN</code>.
          </span>
        </label>

        <label className="block space-y-2">
          <span className="text-sm font-medium">Subject override (optional)</span>
          <input
            className="field"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            maxLength={200}
            placeholder="Supports {{name}}; defaults to Notion title"
          />
        </label>

        {error ? <p className="text-sm text-danger">{error}</p> : null}

        <button
          className="btn btn-primary"
          type="submit"
          disabled={pending || !canManage || lists.length === 0}
        >
          {pending ? "Sending…" : "Send campaign"}
        </button>
      </form>

      {result ? (
        <section className="panel mt-6 space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-[family-name:var(--font-display)] text-xl">
              {result.subject}
            </h3>
            <span
              className={`status-pill ${
                result.status === "completed"
                  ? "status-completed"
                  : "status-sending"
              }`}
            >
              {result.status}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <dt className="text-xs tracking-wide text-muted uppercase">
                Recipients
              </dt>
              <dd className="mt-1 text-2xl font-semibold">{result.recipientCount}</dd>
            </div>
            <div>
              <dt className="text-xs tracking-wide text-muted uppercase">Sent</dt>
              <dd className="mt-1 text-2xl font-semibold text-teal-deep">
                {result.sentCount}
              </dd>
            </div>
            <div>
              <dt className="text-xs tracking-wide text-muted uppercase">
                Skipped
              </dt>
              <dd className="mt-1 text-2xl font-semibold text-amber">
                {result.skippedCount}
              </dd>
            </div>
            <div>
              <dt className="text-xs tracking-wide text-muted uppercase">
                Failed
              </dt>
              <dd className="mt-1 text-2xl font-semibold text-danger">
                {result.failedCount}
              </dd>
            </div>
          </dl>
          <p className="text-sm text-muted">
            Completed {formatDateTime(result.completedAt)} · Notion{" "}
            <span className="font-mono text-xs">{result.notionPageId}</span>
          </p>
        </section>
      ) : null}
    </div>
  );
}
