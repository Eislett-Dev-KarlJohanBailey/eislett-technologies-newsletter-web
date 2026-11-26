"use client";

import { useEffect, useState } from "react";
import {
  ApiClientError,
  getCampaignRequest,
  listCampaignsRequest,
} from "@/lib/api/client";
import type { NewsletterCampaign } from "@/lib/edu/schemas";
import { formatDateTime } from "@/lib/format";

export default function LogsPage() {
  const [campaigns, setCampaigns] = useState<NewsletterCampaign[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<NewsletterCampaign | null>(null);
  const [detailPending, setDetailPending] = useState(false);

  async function loadInitial() {
    setLoading(true);
    setError(null);
    try {
      const page = await listCampaignsRequest({ limit: 20 });
      setCampaigns(page.data);
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load campaign logs.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadInitial();
  }, []);

  async function loadMore() {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      const page = await listCampaignsRequest({
        limit: 20,
        cursor: nextCursor,
      });
      setCampaigns((current) => [...current, ...page.data]);
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load more campaigns.",
      );
    } finally {
      setLoadingMore(false);
    }
  }

  async function openDetail(campaign: NewsletterCampaign) {
    setSelected(campaign);
    setDetailPending(true);
    try {
      const detail = await getCampaignRequest(campaign.id);
      setSelected(detail);
    } catch {
      // Keep the list row data if detail fetch fails.
    } finally {
      setDetailPending(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1.25fr_0.75fr]">
      <section>
        <h2 className="font-[family-name:var(--font-display)] text-3xl text-ink">
          Delivery logs
        </h2>
        <p className="mt-2 text-muted">
          Campaign history with sent, skipped, and failed counts.
        </p>

        {error ? <p className="mt-4 text-sm text-danger">{error}</p> : null}

        <div className="panel mt-6 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead className="bg-[color-mix(in_oklab,var(--mist)_55%,white)] text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Subject</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Sent</th>
                  <th className="px-4 py-3 font-semibold">Skipped</th>
                  <th className="px-4 py-3 font-semibold">Failed</th>
                  <th className="px-4 py-3 font-semibold">When</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td className="px-4 py-6 text-muted" colSpan={6}>
                      Loading campaigns…
                    </td>
                  </tr>
                ) : campaigns.length === 0 ? (
                  <tr>
                    <td className="px-4 py-6 text-muted" colSpan={6}>
                      No campaigns yet. Send one to see logs here.
                    </td>
                  </tr>
                ) : (
                  campaigns.map((campaign) => (
                    <tr
                      key={campaign.id}
                      className="cursor-pointer border-t border-line transition-colors hover:bg-white/70"
                      onClick={() => {
                        void openDetail(campaign);
                      }}
                    >
                      <td className="px-4 py-3 font-medium text-ink">
                        {campaign.subject}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`status-pill ${
                            campaign.status === "completed"
                              ? "status-completed"
                              : "status-sending"
                          }`}
                        >
                          {campaign.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">{campaign.sentCount}</td>
                      <td className="px-4 py-3">{campaign.skippedCount}</td>
                      <td className="px-4 py-3">{campaign.failedCount}</td>
                      <td className="px-4 py-3 text-muted">
                        {formatDateTime(campaign.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {nextCursor ? (
            <div className="border-t border-line p-4">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={loadingMore}
                onClick={() => {
                  void loadMore();
                }}
              >
                {loadingMore ? "Loading…" : "Load more"}
              </button>
            </div>
          ) : null}
        </div>
      </section>

      <aside>
        <h3 className="text-sm font-semibold tracking-[0.14em] text-muted uppercase">
          Campaign detail
        </h3>
        {!selected ? (
          <p className="panel mt-4 p-5 text-sm text-muted">
            Select a campaign row to inspect delivery details.
          </p>
        ) : (
          <article className="panel mt-4 space-y-4 p-5">
            <div className="flex items-start justify-between gap-3">
              <h4 className="font-[family-name:var(--font-display)] text-xl text-ink">
                {selected.subject}
              </h4>
              <span
                className={`status-pill ${
                  selected.status === "completed"
                    ? "status-completed"
                    : "status-sending"
                }`}
              >
                {selected.status}
              </span>
            </div>
            {detailPending ? (
              <p className="text-xs text-muted">Refreshing detail…</p>
            ) : null}
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-muted">Recipients</dt>
                <dd className="font-semibold">{selected.recipientCount}</dd>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <dt className="text-muted">Sent</dt>
                  <dd className="font-semibold text-teal-deep">
                    {selected.sentCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Skipped</dt>
                  <dd className="font-semibold text-amber">
                    {selected.skippedCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Failed</dt>
                  <dd className="font-semibold text-danger">
                    {selected.failedCount}
                  </dd>
                </div>
              </div>
              <div>
                <dt className="text-muted">Notion page</dt>
                <dd className="break-all font-mono text-xs">
                  {selected.notionPageId}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Created</dt>
                <dd>{formatDateTime(selected.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-muted">Completed</dt>
                <dd>{formatDateTime(selected.completedAt)}</dd>
              </div>
              <div>
                <dt className="text-muted">Created by</dt>
                <dd className="break-all font-mono text-xs">
                  {selected.createdBy}
                </dd>
              </div>
            </dl>
          </article>
        )}
      </aside>
    </div>
  );
}
