const EMAIL_RE =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export type RecipientInput = {
  email: string;
  name?: string;
};

export type ParsedRecipients = {
  recipients: RecipientInput[];
  invalidCount: number;
  totalRows: number;
};

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function stripQuotes(value: string): string {
  return value.replace(/^"|"$/g, "").trim();
}

function normalizeName(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, 120);
}

function looksLikeHeader(cells: string[]): boolean {
  const normalized = cells.map((cell) => stripQuotes(cell).toLowerCase());
  return (
    normalized.includes("email") ||
    normalized.includes("email address") ||
    normalized.includes("e-mail") ||
    normalized.includes("emails")
  );
}

function columnIndex(headerCells: string[], aliases: string[]): number {
  const normalized = headerCells.map((cell) => stripQuotes(cell).toLowerCase());
  return normalized.findIndex((cell) => aliases.includes(cell));
}

function parseAngleAddress(raw: string): RecipientInput | null {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(raw);
  if (!match) return null;
  const email = match[2]!.trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) return null;
  return {
    email,
    ...(normalizeName(match[1]) ? { name: normalizeName(match[1]) } : {}),
  };
}

function upsertRecipient(
  map: Map<string, RecipientInput>,
  recipient: RecipientInput,
): void {
  const existing = map.get(recipient.email);
  if (!existing) {
    map.set(recipient.email, recipient);
    return;
  }
  if (!existing.name && recipient.name) {
    map.set(recipient.email, recipient);
  }
}

/** Parse CSV text into unique recipients. Prefers `email`/`name` headers when present. */
export function parseRecipientsFromCsv(text: string): ParsedRecipients {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { recipients: [], invalidCount: 0, totalRows: 0 };
  }

  const firstCells = splitCsvLine(lines[0]!);
  const hasHeader = looksLikeHeader(firstCells);
  const emailIndex = hasHeader
    ? Math.max(0, columnIndex(firstCells, ["email", "email address", "e-mail", "emails"]))
    : 0;
  const nameIndex = hasHeader
    ? columnIndex(firstCells, ["name", "display name", "full name"])
    : firstCells.length > 1
      ? 1
      : -1;
  const dataLines = hasHeader ? lines.slice(1) : lines;

  const unique = new Map<string, RecipientInput>();
  let invalidCount = 0;

  for (const line of dataLines) {
    const cells = splitCsvLine(line);
    const email = stripQuotes(cells[emailIndex] ?? "");
    if (!email) continue;
    if (!EMAIL_RE.test(email) || email.length > 254) {
      invalidCount += 1;
      continue;
    }
    const name =
      nameIndex >= 0 ? normalizeName(stripQuotes(cells[nameIndex] ?? "")) : undefined;
    upsertRecipient(unique, {
      email: email.toLowerCase(),
      ...(name ? { name } : {}),
    });
  }

  return {
    recipients: [...unique.values()],
    invalidCount,
    totalRows: dataLines.length,
  };
}

/**
 * Parse pasted recipients.
 * Supported lines:
 * - `email@example.com`
 * - `email@example.com, Name`
 * - `Name <email@example.com>`
 */
export function parseRecipientsFromPaste(text: string): ParsedRecipients {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const unique = new Map<string, RecipientInput>();
  let invalidCount = 0;
  let totalRows = 0;

  for (const line of lines) {
    totalRows += 1;
    const angled = parseAngleAddress(line);
    if (angled) {
      upsertRecipient(unique, angled);
      continue;
    }

    const cells = splitCsvLine(line);
    if (cells.length >= 2) {
      const first = stripQuotes(cells[0] ?? "");
      const second = stripQuotes(cells[1] ?? "");
      if (EMAIL_RE.test(first) && first.length <= 254) {
        upsertRecipient(unique, {
          email: first.toLowerCase(),
          ...(normalizeName(second) ? { name: normalizeName(second) } : {}),
        });
        continue;
      }
      if (EMAIL_RE.test(second) && second.length <= 254) {
        upsertRecipient(unique, {
          email: second.toLowerCase(),
          ...(normalizeName(first) ? { name: normalizeName(first) } : {}),
        });
        continue;
      }
      invalidCount += 1;
      continue;
    }

    const email = stripQuotes(cells[0] ?? "");
    if (!EMAIL_RE.test(email) || email.length > 254) {
      invalidCount += 1;
      continue;
    }
    upsertRecipient(unique, { email: email.toLowerCase() });
  }

  // Also accept a single-line comma/semicolon separated email-only paste.
  if (unique.size === 0 && text.trim() && lines.length <= 1) {
    const parts = text
      .split(/[\s,;]+/)
      .map((part) => part.trim())
      .filter(Boolean);
    totalRows = parts.length;
    invalidCount = 0;
    for (const raw of parts) {
      if (!EMAIL_RE.test(raw) || raw.length > 254) {
        invalidCount += 1;
        continue;
      }
      upsertRecipient(unique, { email: raw.toLowerCase() });
    }
  }

  return {
    recipients: [...unique.values()],
    invalidCount,
    totalRows,
  };
}

export function formatRecipientsForEditor(
  recipients: readonly RecipientInput[],
): string {
  return recipients
    .map((recipient) =>
      recipient.name
        ? `${recipient.email}, ${recipient.name}`
        : recipient.email,
    )
    .join("\n");
}
