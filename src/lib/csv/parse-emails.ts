const EMAIL_RE =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export type ParsedEmailCsv = {
  emails: string[];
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

function findEmailColumnIndex(headerCells: string[]): number {
  const normalized = headerCells.map((cell) =>
    cell.replace(/^"|"$/g, "").trim().toLowerCase(),
  );
  const exact = normalized.findIndex(
    (cell) => cell === "email" || cell === "email address" || cell === "e-mail",
  );
  if (exact >= 0) return exact;
  return 0;
}

function looksLikeHeader(firstCell: string): boolean {
  const value = firstCell.trim().toLowerCase();
  return (
    value === "email" ||
    value === "email address" ||
    value === "e-mail" ||
    value === "emails"
  );
}

/** Extract unique emails from CSV text. Uses an `email` header when present, otherwise the first column. */
export function parseEmailsFromCsv(text: string): ParsedEmailCsv {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { emails: [], invalidCount: 0, totalRows: 0 };
  }

  const firstCells = splitCsvLine(lines[0]!);
  const hasHeader = looksLikeHeader(firstCells[0] ?? "");
  const columnIndex = hasHeader ? findEmailColumnIndex(firstCells) : 0;
  const dataLines = hasHeader ? lines.slice(1) : lines;

  const unique = new Set<string>();
  let invalidCount = 0;

  for (const line of dataLines) {
    const cells = splitCsvLine(line);
    const raw = (cells[columnIndex] ?? "").replace(/^"|"$/g, "").trim();
    if (!raw) continue;
    if (!EMAIL_RE.test(raw) || raw.length > 254) {
      invalidCount += 1;
      continue;
    }
    unique.add(raw.toLowerCase());
  }

  return {
    emails: [...unique],
    invalidCount,
    totalRows: dataLines.length,
  };
}

export function parseEmailsFromPaste(text: string): ParsedEmailCsv {
  const parts = text
    .split(/[\s,;]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const unique = new Set<string>();
  let invalidCount = 0;

  for (const raw of parts) {
    if (!EMAIL_RE.test(raw) || raw.length > 254) {
      invalidCount += 1;
      continue;
    }
    unique.add(raw.toLowerCase());
  }

  return {
    emails: [...unique],
    invalidCount,
    totalRows: parts.length,
  };
}
