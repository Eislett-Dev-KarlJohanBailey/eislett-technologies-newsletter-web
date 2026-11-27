"use client";

import { useEffect, useState } from "react";
import {
  ApiClientError,
  listEmailDeliveriesRequest,
} from "@/lib/api/client";
import { useSession } from "@/lib/auth/session-context";
import {
  canReadEmailDeliveries,
  type EmailDelivery,
} from "@/lib/edu/schemas";
import { formatDateTime } from "@/lib/format";

type StatusFilter = "" | "reserved" | "sent" | "failed";
type PurposeFilter = "" | "transactional" | "marketing" | "alert";

export default function LogsPage() {
  const { session } = useSession();
  const canRead = session
    ? canReadEmailDeliveries(session.permissions)
    : false;

  const [deliveries, setDeliveries] = useState<EmailDelivery[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<EmailDelivery | null>(null);
  const [status, setStatus] = useState<StatusFilter>("");
  const [purpose, setPurpose] = useState<PurposeFilter>("");
  const [recipient, setRecipient] = useState("");

  async function loadInitial() {
    if (!canRead) {
      setLoading(false);
      setError(
        "This account needs system:read to view email delivery logs.",
      );
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const page = await listEmailDeliveriesRequest({
        limit: 25,
        ...(status ? { status } : {}),
        ...(purpose ? { purpose } : {}),
        ...(recipient.trim() ? { recipient: recipient.trim() } : {}),
      });
      setDeliveries(page.data);
      setNextCursor(page.nextCursor);
      setSelected(page.data[0] ?? null);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load email delivery logs.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadInitial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canRead]);

  async function loadMore() {
    if (!nextCursor) return;
    setLoadingMore(true);
    try {
      const page = await listEmailDeliveriesRequest({
        limit: 25,
        cursor: nextCursor,
        ...(status ? { status } : {}),
        ...(purpose ? { purpose } : {}),
        ...(recipient.trim() ? { recipient: recipient.trim() } : {}),
      });
      setDeliveries((current) => [...current, ...page.data]);
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to load more deliveries.",
      );
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1.25fr_0.75fr]">
      <section>
        <h2 className="font-[family-name:var(--font-display)] text-3xl text-ink">
          Delivery logs
        </h2>
        <p className="mt-2 text-muted">
          Redacted email delivery metadata from{" "}
          <code className="rounded bg-mist px-1.5 py-0.5 text-sm">
            GET /admin/email-deliveries
          </code>
          .
        </p>

        <form
          className="mt-6 flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void loadInitial();
          }}
        >
          <label className="space-y-1 text-sm">
            <span className="text-muted">Status</span>
            <select
              className="field min-h-10"
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as StatusFilter)
              }
            >
              <option value="">All</option>
              <option value="sent">Sent</option>
              <option value="failed">Failed</option>
              <option value="reserved">Reserved</option>
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-muted">Purpose</span>
            <select
              className="field min-h-10"
              value={purpose}
              onChange={(event) =>
                setPurpose(event.target.value as PurposeFilter)
              }
            >
              <option value="">All</option>
              <option value="marketing">Marketing</option>
              <option value="transactional">Transactional</option>
              <option value="alert">Alert</option>
            </select>
          </label>
          <label className="min-w-[14rem] flex-1 space-y-1 text-sm">
            <span className="text-muted">Recipient</span>
            <input
              className="field min-h-10"
              type="email"
              value={recipient}
              onChange={(event) => setRecipient(event.target.value)}
              placeholder="exact@email.com"
            />
          </label>
          <button type="submit" className="btn btn-secondary min-h-10">
            Apply
          </button>
        </form>

        {error ? <p className="mt-4 text-sm text-danger">{error}</p> : null}

        <div className="panel mt-6 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead className="bg-[color-mix(in_oklab,var(--mist)_55%,white)] text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-4 py-3 font-semibold">Recipient</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Purpose</th>
                  <th className="px-4 py-3 font-semibold">Topic</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td className="px-4 py-6 text-muted" colSpan={5}>
                      Loading deliveries…
                    </td>
                  </tr>
                ) : deliveries.length === 0 ? (
                  <tr>
                    <td className="px-4 py-6 text-muted" colSpan={5}>
                      No delivery logs match these filters.
                    </td>
                  </tr>
                ) : (
                  deliveries.map((delivery) => (
                    <tr
                      key={delivery.id}
                      className="cursor-pointer border-t border-line transition-colors hover:bg-white/70"
                      onClick={() => setSelected(delivery)}
                    >
                      <td className="px-4 py-3 font-medium text-ink">
                        {delivery.recipient}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill status={delivery.status} />
                      </td>
                      <td className="px-4 py-3 capitalize">{delivery.purpose}</td>
                      <td className="px-4 py-3 text-muted">
                        {delivery.unsubscribeTopic ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {formatDateTime(delivery.createdAt)}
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
          Delivery detail
        </h3>
        {!selected ? (
          <p className="panel mt-4 p-5 text-sm text-muted">
            Select a delivery row to inspect redacted metadata.
          </p>
        ) : (
          <article className="panel mt-4 space-y-4 p-5">
            <div className="flex items-start justify-between gap-3">
              <h4 className="break-all font-[family-name:var(--font-display)] text-xl text-ink">
                {selected.recipient}
              </h4>
              <StatusPill status={selected.status} />
            </div>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-muted">Purpose</dt>
                <dd className="capitalize font-semibold">{selected.purpose}</dd>
              </div>
              <div>
                <dt className="text-muted">Configuration</dt>
                <dd className="break-all font-mono text-xs">
                  {selected.configurationId}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Unsubscribe topic</dt>
                <dd>{selected.unsubscribeTopic ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-muted">Failure code</dt>
                <dd className="font-mono text-xs text-danger">
                  {selected.failureCode ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Created</dt>
                <dd>{formatDateTime(selected.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-muted">Sent</dt>
                <dd>{formatDateTime(selected.sentAt)}</dd>
              </div>
              <div>
                <dt className="text-muted">Delivery ID</dt>
                <dd className="break-all font-mono text-xs">{selected.id}</dd>
              </div>
            </dl>
          </article>
        )}
      </aside>
    </div>
  );
}

function StatusPill({ status }: { status: EmailDelivery["status"] }) {
  const className =
    status === "sent"
      ? "status-completed"
      : status === "failed"
        ? "bg-[color-mix(in_oklab,var(--danger)_14%,white)] text-danger"
        : "status-sending";
  return <span className={`status-pill ${className}`}>{status}</span>;
}
