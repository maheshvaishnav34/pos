import { BadRequestException } from '@nestjs/common';

const MAX_CSV_CHARS = 2 * 1024 * 1024;
const MAX_CSV_ROWS = 5000;
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export interface ParsedCsvTable {
  headers: string[];
  rows: Array<{
    rowNumber: number;
    values: Record<string, string>;
  }>;
}

export function parseCsvTable(rawInput: string): ParsedCsvTable {
  const input = rawInput.startsWith('\uFEFF') ? rawInput.slice(1) : rawInput;
  if (input.length === 0 || input.trim().length === 0) {
    throw new BadRequestException('CSV content is empty');
  }
  if (input.length > MAX_CSV_CHARS) {
    throw new BadRequestException('CSV payload exceeds maximum allowed size of 2 MB');
  }

  const matrix: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (currentCell.length > 0) {
        throw new BadRequestException(
          `Malformed CSV near row ${matrix.length + 1}: unexpected quote inside unquoted field`,
        );
      }
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell);
      currentCell = '';
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentCell);
      matrix.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else if (ch === '\n') {
      currentRow.push(currentCell);
      matrix.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (inQuotes) {
    throw new BadRequestException('Malformed CSV: unclosed quoted string');
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    matrix.push(currentRow);
  }

  const nonEmptyRows = matrix.filter((row) => row.some((cell) => cell.trim().length > 0));
  if (nonEmptyRows.length < 2) {
    throw new BadRequestException('CSV must contain a header row and at least one data row');
  }
  if (nonEmptyRows.length - 1 > MAX_CSV_ROWS) {
    throw new BadRequestException(`CSV exceeds maximum row limit of ${MAX_CSV_ROWS}`);
  }

  const rawHeaders = nonEmptyRows[0].map((h) => h.trim());
  const normalizedHeaders = rawHeaders.map((h) => normalizeHeaderName(h));
  if (normalizedHeaders.some((h) => h.length === 0)) {
    throw new BadRequestException('CSV header row contains an empty column name');
  }

  const rows: ParsedCsvTable['rows'] = [];
  for (let r = 1; r < nonEmptyRows.length; r += 1) {
    const rawRow = nonEmptyRows[r];
    const values: Record<string, string> = {};
    for (let c = 0; c < normalizedHeaders.length; c += 1) {
      values[normalizedHeaders[c]] = (rawRow[c] ?? '').trim();
    }
    rows.push({
      rowNumber: r + 1,
      values,
    });
  }

  return { headers: rawHeaders, rows };
}

export function normalizeHeaderName(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function sanitizeCsvFormulaCell(value: string): string {
  if (value.length > 0 && FORMULA_PREFIX_RE.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  const safeStr = sanitizeCsvFormulaCell(String(value));
  if (
    safeStr.includes(',') ||
    safeStr.includes('"') ||
    safeStr.includes('\n') ||
    safeStr.includes('\r')
  ) {
    return `"${safeStr.replace(/"/g, '""')}"`;
  }
  return safeStr;
}

export function serializeCsv(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): string {
  const lines: string[] = [headers.map((h) => escapeCsvCell(h)).join(',')];
  for (const row of rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell)).join(','));
  }
  return `${lines.join('\n')}\n`;
}
