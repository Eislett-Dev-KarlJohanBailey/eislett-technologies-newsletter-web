"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ApiClientError,
  addRecipientsRequest,
  createEmailListRequest,
  listEmailListsRequest,
} from "@/lib/api/client";
import {
  parseEmailsFromCsv,
  parseEmailsFromPaste,
} from "@/lib/csv/parse-emails";
import { formatDateTime } from "@/lib/format";
import type { EmailList } from "@/lib/edu/schemas";
import { useSession } from "@/lib/auth/session-context";

type Mode = "create" | "append";

export default function EmailsPage() {
  const { canManage } = useSession();
  const [lists, setLists] = useState<EmailList[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const [mode, setMode] = useState<Mode>("create");
  const [name, setName] = useState("");
  const [listId, setListId] = useState("");
  const [recipientsText, setRecipientsText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);

  const parsed = useMemo(
    () => parseEmailsFromPaste(recipientsText),
    [recipientsText],
  );

  async function refreshLists() {
    setLoading(true);
    setError(null);
    try {
      const page = await listEmailListsRequest({ limit: 50 });
      setLists(page.data);
      if (!listId && page.data[0]) setListId(page.data[0].id);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Unable to load lists.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshLists();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onCsvChange(file: File | null) {
    if (!file) return;
    setFileName(file.name);
    setError(null);
    setSuccess(null);
    const text = await file.text();
    const next = parseEmailsFromCsv(text);
    setRecipientsText(next.emails.join("\n"));
    if (next.emails.length === 0) {
      setError(
        next.invalidCount > 0
          ? `No valid emails in ${file.name} (${next.invalidCount} invalid).`
          : `No emails found in ${file.name}.`,
      );
    }
  }

  function clearRecipients() {
    setRecipientsText("");
    setFileName(null);
    setError(null);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) {
      setError("This account cannot manage newsletter lists.");
      return;
    }

    const emails = parsed.emails;
    if (emails.length === 0) {
      setError("Add at least one valid email address.");
      return;
    }

    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      if (mode === "create") {
        if (!name.trim()) {
          setError("List name is required.");
          return;
        }
        const created = await createEmailListRequest({
          name: name.trim(),
          emails,
        });
        setSuccess(
          `Created “${created.name}” with ${created.recipientCount} recipient${created.recipientCount === 1 ? "" : "s"}.`,
        );
        setName("");
        clearRecipients();
        await refreshLists();
        setListId(created.id);
      } else {
        if (!listId) {
          setError("Choose a list to update.");
          return;
        }
        const result = await addRecipientsRequest({
          listId,
          emails,
        });
        setSuccess(
          `Added ${result.added} new recipient${result.added === 1 ? "" : "s"} to “${result.data.name}”.`,
        );
        clearRecipients();
        await refreshLists();
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Unable to save emails.",
      );
    } finally {
      setPending(false);
    }
  }

  const hasRecipientsText = recipientsText.trim().length > 0;

  return (
    <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
      <section>
        <h2 className="font-[family-name:var(--font-display)] text-3xl text-ink">
          Email lists
        </h2>
        <p className="mt-2 max-w-xl text-muted">
          Upload a CSV or paste addresses to create a list, or append to an
          existing one.
        </p>

        <form className="panel mt-8 space-y-5 p-6 md:p-7" onSubmit={onSubmit}>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`btn min-h-10 px-4 text-sm ${mode === "create" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setMode("create")}
            >
              Create list
            </button>
            <button
              type="button"
              className={`btn min-h-10 px-4 text-sm ${mode === "append" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setMode("append")}
            >
              Add to list
            </button>
          </div>

          {mode === "create" ? (
            <label className="block space-y-2">
              <span className="text-sm font-medium">List name</span>
              <input
                className="field"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Product updates"
                required
              />
            </label>
          ) : (
            <label className="block space-y-2">
              <span className="text-sm font-medium">Existing list</span>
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
          )}

          <div className="space-y-2">
            <div className="flex items-end justify-between gap-3">
              <label className="block flex-1 space-y-2">
                <span className="text-sm font-medium">Recipients</span>
                <input
                  className="field file:mr-3 file:rounded-full file:border-0 file:bg-mist file:px-3 file:py-1.5 file:text-sm file:font-semibold"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(event) => {
                    void onCsvChange(event.target.files?.[0] ?? null);
                    event.target.value = "";
                  }}
                />
              </label>
              {hasRecipientsText ? (
                <button
                  type="button"
                  className="btn btn-ghost min-h-10 px-3 text-sm"
                  onClick={clearRecipients}
                >
                  Clear
                </button>
              ) : null}
            </div>
            <p className="text-xs text-muted">
              {fileName
                ? `Loaded from ${fileName}. Edit the list below before saving.`
                : "CSV with an email column, or paste addresses below."}
            </p>
            <textarea
              className="field min-h-40 resize-y"
              value={recipientsText}
              onChange={(event) => {
                setRecipientsText(event.target.value);
                setSuccess(null);
                setError(null);
              }}
              placeholder={"one@example.com\ntwo@example.com"}
              aria-label="Recipient emails"
            />
            {hasRecipientsText ? (
              <p className="text-sm text-muted">
                <span className="font-medium text-teal-deep">
                  {parsed.emails.length} valid
                </span>
                {parsed.invalidCount > 0
                  ? ` · ${parsed.invalidCount} invalid skipped`
                  : null}
              </p>
            ) : null}
          </div>

          {error ? <p className="text-sm text-danger">{error}</p> : null}
          {success ? <p className="text-sm text-teal-deep">{success}</p> : null}

          <button
            className="btn btn-primary"
            type="submit"
            disabled={pending || !canManage || parsed.emails.length === 0}
          >
            {pending
              ? "Saving…"
              : mode === "create"
                ? "Create list"
                : "Add recipients"}
          </button>
          {!canManage ? (
            <p className="text-sm text-amber">
              Read-only session — managing lists requires newsletters:manage.
            </p>
          ) : null}
        </form>
      </section>

      <section>
        <h3 className="text-sm font-semibold tracking-[0.14em] text-muted uppercase">
          Saved lists
        </h3>
        <div className="mt-4 space-y-3">
          {loading ? (
            <p className="text-sm text-muted">Loading lists…</p>
          ) : lists.length === 0 ? (
            <p className="panel p-5 text-sm text-muted">
              No lists yet. Create one with a CSV or pasted addresses.
            </p>
          ) : (
            lists.map((list) => (
              <article key={list.id} className="panel p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="font-semibold text-ink">{list.name}</h4>
                    <p className="mt-1 text-sm text-muted">
                      {list.recipientCount} recipient
                      {list.recipientCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary min-h-9 px-3 text-xs"
                    onClick={() => {
                      setMode("append");
                      setListId(list.id);
                    }}
                  >
                    Add emails
                  </button>
                </div>
                <p className="mt-3 text-xs text-muted">
                  Updated {formatDateTime(list.updatedAt)}
                </p>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
