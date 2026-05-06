import ExcelJS from 'exceljs';

export function normalizeTableHeaders(cells: string[]): string[] {
  const seen = new Map<string, number>();
  return cells.map((cell, index) => {
    const fallback = `列 ${index + 1}`;
    const base = cell.trim() || fallback;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base} (${count + 1})`;
  });
}

export function tableRowToTextCells(row: unknown[]): string[] {
  return row.map((cell) => tableCellToText(cell));
}

export function worksheetToRows(worksheet: ExcelJS.Worksheet): string[][] {
  const rows: string[][] = [];
  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      cells[columnNumber - 1] = tableCellToText(cell.value);
    });
    rows[rowNumber - 1] = cells;
  });

  return rows.filter((row) => row?.some((cell) => cell !== ''));
}

export function tableCellToText(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  }
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') {
      return value.text;
    }
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => String(part?.text ?? '')).join('');
    }
    if ('result' in value) {
      return tableCellToText(value.result);
    }
    if ('formula' in value && typeof value.formula === 'string') {
      return `=${value.formula}`;
    }
    try {
      return JSON.stringify(value);
    } catch (_error) {
      return String(value);
    }
  }

  return String(value);
}

export function isDelimitedRecordComplete(record: string): boolean {
  let inQuotes = false;
  for (let i = 0; i < record.length; i += 1) {
    const ch = record[i];
    if (ch !== '"') {
      continue;
    }

    if (inQuotes && record[i + 1] === '"') {
      i += 1;
      continue;
    }

    inQuotes = !inQuotes;
  }

  return !inQuotes;
}

export function parseDelimitedRow(record: string, delimiter: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < record.length; i += 1) {
    const ch = record[i];
    if (ch === '"') {
      if (inQuotes && record[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (ch === delimiter && !inQuotes) {
      cells.push(cell);
      cell = '';
      continue;
    }

    if (ch !== '\r') {
      cell += ch;
    }
  }

  cells.push(cell);
  return cells;
}
