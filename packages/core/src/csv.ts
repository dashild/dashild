const FORMULA_PREFIX = /^[=@\t\r]/;
const SAFE_SIGNED_NUMBER = /^[+-]\d+(?:[.,]\d+)?$/;

/** Escapes a value for a CSV cell (RFC 4180) and neutralizes formulas. */
function escapeCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text =
    value instanceof Date
      ? value.toISOString()
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);

  // A spreadsheet evaluates a leading =, @, tab or CR as a formula. A leading
  // + or - is only dangerous when it is not a plain signed number. Prefix with
  // an apostrophe so Excel/Calc/LibreOffice keep the cell as text.
  const safe =
    FORMULA_PREFIX.test(text) ||
    ((text.startsWith("+") || text.startsWith("-")) &&
      !SAFE_SIGNED_NUMBER.test(text))
      ? `'${text}`
      : text;

  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Serializes a header row and data rows. */
export function toCsv(
  headers: string[],
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
): string {
  const lines = [headers.map(escapeCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(escapeCell).join(","));
  }
  return `${lines.join("\n")}\n`;
}

/**
 * Parses CSV text into rows. Supports quoted cells, escaped quotes, and
 * commas/newlines inside quotes. A leading BOM and CRLF are ignored.
 */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];

    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      cell = "";
      continue;
    }

    cell += char;
  }

  if (cell !== "" || row.length > 0) {
    row.push(cell);
    if (row.some((value) => value !== "")) rows.push(row);
  }

  return rows;
}
