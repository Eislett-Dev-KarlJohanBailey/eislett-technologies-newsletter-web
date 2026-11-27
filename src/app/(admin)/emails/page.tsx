"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ApiClientError,
  addRecipientsRequest,
  createEmailListRequest,
  listEmailListsRequest,
} from "@/lib/api/client";
import {
  parseRecipientsFromCsv,
  parseRecipientsFromPaste,
  type RecipientInput,
} from "@/lib/csv/parse-recipients";
import { formatDateTime } from "@/lib/format";
import type { EmailList } from "@/lib/edu/schemas";
import { useSession } from "@/lib/auth/session-context";

type Mode = "create" | "append";

type RecipientRow = {
  key: string;
  email: string;
  name: string;
};

const EMAIL_RE =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

function newRow(partial?: Partial<RecipientRow>): RecipientRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    email: partial?.email ?? "",
    name: partial?.name ?? "",
  };
}

function mergeRecipients(
  current: RecipientRow[],
  incoming: readonly RecipientInput[],
): RecipientRow[] {
  const map = new Map<string, RecipientRow>();
  for (const row of current) {
    const email = row.email.trim().toLowerCase();
    if (!email) continue;
    map.set(email, { ...row, email });
  }
  for (const recipient of incoming) {
    const email = recipient.email.trim().toLowerCase();
    if (!email) continue;
    const existing = map.get(email);
    map.set(email, {
      key: existing?.key ?? newRow().key,
      email,
      name: recipient.name?.trim() || existing?.name || "",
    });
  }
  const merged = [...map.values()];
  return merged.length > 0 ? merged : [newRow()];
}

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
  const [rows, setRows] = useState<RecipientRow[]>([newRow()]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const validRecipients = useMemo(() => {
    const map = new Map<string, RecipientInput>();
    for (const row of rows) {
      const email = row.email.trim().toLowerCase();
      if (!EMAIL_RE.test(email) || email.length > 254) continue;
      const displayName = row.name.trim().slice(0, 120);
      map.set(email, {
        email,
        ...(displayName ? { name: displayName } : {}),
      });
    }
    return [...map.values()];
  }, [rows]);

  const namedCount = validRecipients.filter((row) => row.name).length;
  const invalidRowCount = rows.filter((row) => {
    const email = row.email.trim();
    return email.length > 0 && !EMAIL_RE.test(email);
  }).length;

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

  function applyImported(
    incoming: readonly RecipientInput[],
    sourceLabel: string,
    invalidCount: number,
  ) {
    if (incoming.length === 0) {
      setError(
        invalidCount > 0
          ? `No valid emails found in ${sourceLabel} (${invalidCount} invalid).`
          : `No emails found in ${sourceLabel}.`,
      );
      return;
    }
    setRows((current) => mergeRecipients(current, incoming));
    setImportNotice(
      `Imported ${incoming.length} from ${sourceLabel}${
        invalidCount ? ` · ${invalidCount} skipped` : ""
      }.`,
    );
    setError(null);
    setSuccess(null);
  }

  async function onCsvChange(file: File | null) {
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    const next = parseRecipientsFromCsv(text);
    applyImported(next.recipients, file.name, next.invalidCount);
  }

  function importPaste() {
    const next = parseRecipientsFromPaste(pasteText);
    applyImported(next.recipients, "paste", next.invalidCount);
    if (next.recipients.length > 0) {
      setPasteText("");
      setShowPaste(false);
    }
  }

  function clearRecipients() {
    setRows([newRow()]);
    setFileName(null);
    setImportNotice(null);
    setPasteText("");
    setError(null);
  }

  function updateRow(key: string, patch: Partial<RecipientRow>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
    setSuccess(null);
    setImportNotice(null);
  }

  function removeRow(key: string) {
    setRows((current) => {
      const next = current.filter((row) => row.key !== key);
      return next.length > 0 ? next : [newRow()];
    });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) {
      setError("This account cannot manage newsletter lists.");
      return;
    }
    if (validRecipients.length === 0) {
      setError("Add at least one valid email address.");
      return;
    }

    setPending(true);
    setError(null);
    setSuccess(null);
    setImportNotice(null);
    try {
      if (mode === "create") {
        if (!name.trim()) {
          setError("List name is required.");
          return;
        }
        const created = await createEmailListRequest({
          name: name.trim(),
          recipients: validRecipients,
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
          recipients: validRecipients,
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

  return (
    <div className="grid gap-10 lg:grid-cols-[1.15fr_0.85fr]">
      <section>
        <h2 className="font-[family-name:var(--font-display)] text-3xl text-ink">
          Email lists
        </h2>
        <p className="mt-2 max-w-xl text-muted">
          Build a recipient list with email + optional display name. Names fill{" "}
          <code className="rounded bg-mist px-1.5 py-0.5 text-sm">
            {"{{name}}"}
          </code>{" "}
          in Notion newsletters.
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
                placeholder="Weekly readers"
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

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-medium">Recipients</h3>
                <p className="mt-1 text-xs text-muted">
                  Email is required. Name is optional for personalization.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="btn btn-secondary min-h-10 cursor-pointer px-4 text-sm">
                  Upload CSV
                  <input
                    className="sr-only"
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(event) => {
                      void onCsvChange(event.target.files?.[0] ?? null);
                      event.target.value = "";
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-secondary min-h-10 px-4 text-sm"
                  onClick={() => setShowPaste((open) => !open)}
                >
                  {showPaste ? "Hide paste" : "Paste list"}
                </button>
                {validRecipients.length > 0 ||
                rows.some((row) => row.email || row.name) ? (
                  <button
                    type="button"
                    className="btn btn-ghost min-h-10 px-3 text-sm"
                    onClick={clearRecipients}
                  >
                    Clear
                  </button>
                ) : null}
              </div>
            </div>

            {fileName ? (
              <p className="text-xs text-muted">Loaded from {fileName}</p>
            ) : null}

            {showPaste ? (
              <div className="space-y-3 rounded-[14px] border border-line bg-white/70 p-4">
                <p className="text-sm text-muted">
                  Paste one person per line. We’ll sort email vs name for you,
                  then put them into the table.
                </p>
                <textarea
                  className="field min-h-28 resize-y font-mono text-sm"
                  value={pasteText}
                  onChange={(event) => setPasteText(event.target.value)}
                  placeholder={
                    "avery@example.com, Avery\nreader@example.com\nBlair Chen <blair@example.com>"
                  }
                />
                <button
                  type="button"
                  className="btn btn-secondary min-h-10 text-sm"
                  onClick={importPaste}
                  disabled={!pasteText.trim()}
                >
                  Import into table
                </button>
              </div>
            ) : null}

            <div className="overflow-hidden rounded-[14px] border border-line bg-white">
              <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] gap-2 border-b border-line bg-[color-mix(in_oklab,var(--mist)_45%,white)] px-3 py-2 text-xs font-semibold tracking-wide text-muted uppercase">
                <span>Email</span>
                <span>Name</span>
                <span className="w-10" />
              </div>
              <div className="divide-y divide-[color-mix(in_oklab,var(--ink)_8%,transparent)]">
                {rows.map((row, index) => {
                  const email = row.email.trim();
                  const invalid = email.length > 0 && !EMAIL_RE.test(email);
                  return (
                    <div
                      key={row.key}
                      className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] items-center gap-2 px-3 py-2"
                    >
                      <input
                        className={`field min-h-11 ${invalid ? "border-danger" : ""}`}
                        type="email"
                        value={row.email}
                        placeholder="person@example.com"
                        aria-label={`Recipient email ${index + 1}`}
                        onChange={(event) =>
                          updateRow(row.key, { email: event.target.value })
                        }
                      />
                      <input
                        className="field min-h-11"
                        value={row.name}
                        placeholder="Optional name"
                        aria-label={`Recipient name ${index + 1}`}
                        onChange={(event) =>
                          updateRow(row.key, { name: event.target.value })
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-ghost min-h-11 w-10 px-0 text-lg text-muted"
                        aria-label={`Remove recipient ${index + 1}`}
                        onClick={() => removeRow(row.key)}
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                className="btn btn-secondary min-h-10 text-sm"
                onClick={() => setRows((current) => [...current, newRow()])}
              >
                Add person
              </button>
              <p className="text-sm text-muted">
                <span className="font-medium text-teal-deep">
                  {validRecipients.length} ready
                </span>
                {namedCount > 0 ? ` · ${namedCount} named` : null}
                {invalidRowCount > 0
                  ? ` · ${invalidRowCount} invalid email${invalidRowCount === 1 ? "" : "s"}`
                  : null}
              </p>
            </div>
          </div>

          {importNotice ? (
            <p className="text-sm text-teal-deep">{importNotice}</p>
          ) : null}
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          {success ? <p className="text-sm text-teal-deep">{success}</p> : null}

          <button
            className="btn btn-primary"
            type="submit"
            disabled={pending || !canManage || validRecipients.length === 0}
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
              No lists yet. Create one with recipients below.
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
