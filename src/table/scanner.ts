import * as fs from 'node:fs';
import * as readline from 'node:readline';
import ExcelJS from 'exceljs';
import { detectTableKind } from './fileTypes';
import {
  isDelimitedRecordComplete,
  normalizeTableHeaders,
  parseDelimitedRow,
  tableRowToTextCells,
  worksheetToRows,
} from './utils';
import type { TableKind } from '../types';

export type TableRow = {
  rowNo: number;
  cells: string[];
};

export type TableScannerMessage =
  | { type: 'tablePlaceholder'; filePath: string; tableKind: TableKind }
  | {
      type: 'tableStarted';
      filePath: string;
      tableKind: TableKind;
      sheets: string[];
      activeSheet: string;
      maxRows: number;
    }
  | { type: 'tableHeader'; columns: string[] }
  | { type: 'tableRows'; rows: TableRow[] }
  | {
      type: 'tableFinished';
      totalRows: number;
      displayed: number;
      physicalLines: number;
      fileSize: number;
      truncated: boolean;
    };

export type TableScanOptions = {
  filePath: string;
  maxRows: number;
  readChunkSize: number;
  selectedSheetName?: string;
  emit: (message: TableScannerMessage) => void;
  isCancelled: () => boolean;
};

export type TableScanResult = {
  activeSheetName?: string;
};

export async function scanTableFile(options: TableScanOptions): Promise<TableScanResult> {
  const tableKind = detectTableKind(options.filePath);
  if (tableKind === 'xlsx') {
    return scanXlsxTable(options);
  }

  if (tableKind === 'xls' || tableKind === 'unknown') {
    options.emit({
      type: 'tablePlaceholder',
      filePath: options.filePath,
      tableKind,
    });
    return {};
  }

  await scanDelimitedTable(options, tableKind === 'tsv' ? '\t' : ',');
  return {};
}

async function scanDelimitedTable(options: TableScanOptions, delimiter: string): Promise<void> {
  const {
    filePath,
    maxRows,
    readChunkSize,
    emit,
    isCancelled,
  } = options;
  const tableKind = detectTableKind(filePath);

  emit({
    type: 'tableStarted',
    filePath,
    tableKind,
    sheets: [],
    activeSheet: '',
    maxRows,
  });

  const stat = await fs.promises.stat(filePath);
  const stream = fs.createReadStream(filePath, {
    encoding: 'utf8',
    highWaterMark: readChunkSize,
  });
  const rl = readline.createInterface({
    input: stream,
    crlfDelay: Infinity,
  });

  const batch: TableRow[] = [];
  let physicalLineNo = 0;
  let logicalRowNo = 0;
  let displayed = 0;
  let truncated = false;
  let pendingRecord = '';

  try {
    for await (const text of rl) {
      if (isCancelled()) {
        rl.close();
        stream.destroy();
        return;
      }

      physicalLineNo += 1;
      pendingRecord = pendingRecord ? `${pendingRecord}\n${text}` : text;
      if (!isDelimitedRecordComplete(pendingRecord)) {
        continue;
      }

      logicalRowNo += 1;
      const cells = parseDelimitedRow(pendingRecord, delimiter);
      pendingRecord = '';

      if (logicalRowNo === 1) {
        emit({ type: 'tableHeader', columns: normalizeTableHeaders(cells) });
        continue;
      }

      if (displayed >= maxRows) {
        truncated = true;
        continue;
      }

      displayed += 1;
      batch.push({ rowNo: logicalRowNo, cells });
      if (batch.length >= 500) {
        emit({ type: 'tableRows', rows: batch.splice(0) });
      }
    }
  } finally {
    rl.close();
  }

  if (isCancelled()) {
    return;
  }

  if (pendingRecord) {
    logicalRowNo += 1;
    const cells = parseDelimitedRow(pendingRecord, delimiter);
    if (logicalRowNo === 1) {
      emit({ type: 'tableHeader', columns: normalizeTableHeaders(cells) });
    } else if (displayed < maxRows) {
      displayed += 1;
      batch.push({ rowNo: logicalRowNo, cells });
    } else {
      truncated = true;
    }
  }

  if (batch.length) {
    emit({ type: 'tableRows', rows: batch });
  }

  emit({
    type: 'tableFinished',
    totalRows: logicalRowNo,
    displayed,
    physicalLines: physicalLineNo,
    fileSize: stat.size,
    truncated,
  });
}

async function scanXlsxTable(options: TableScanOptions): Promise<TableScanResult> {
  const {
    filePath,
    maxRows,
    selectedSheetName,
    emit,
    isCancelled,
  } = options;

  emit({
    type: 'tableStarted',
    filePath,
    tableKind: 'xlsx',
    sheets: [],
    activeSheet: '',
    maxRows,
  });

  const stat = await fs.promises.stat(filePath);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  if (isCancelled()) {
    return {};
  }

  const sheetNames = workbook.worksheets.map((sheet) => sheet.name);
  const worksheet = selectedSheetName
    ? workbook.getWorksheet(selectedSheetName) ?? workbook.worksheets[0]
    : workbook.worksheets[0];
  const activeSheetName = selectedSheetName && workbook.getWorksheet(selectedSheetName)
    ? selectedSheetName
    : sheetNames[0];

  if (!worksheet) {
    emit({ type: 'tableHeader', columns: [] });
    emit({
      type: 'tableFinished',
      totalRows: 0,
      displayed: 0,
      physicalLines: 0,
      fileSize: stat.size,
      truncated: false,
    });
    return { activeSheetName };
  }

  const sheetRows = worksheetToRows(worksheet);

  emit({
    type: 'tableStarted',
    filePath,
    tableKind: 'xlsx',
    sheets: sheetNames,
    activeSheet: activeSheetName,
    maxRows,
  });

  const header = tableRowToTextCells(sheetRows[0] ?? []);
  emit({ type: 'tableHeader', columns: normalizeTableHeaders(header) });

  const batch: TableRow[] = [];
  let displayed = 0;
  let truncated = false;
  for (let index = 1; index < sheetRows.length; index += 1) {
    if (isCancelled()) {
      return {};
    }

    if (displayed >= maxRows) {
      truncated = true;
      continue;
    }

    const cells = tableRowToTextCells(sheetRows[index]);
    if (!cells.some((cell) => cell !== '')) {
      continue;
    }

    displayed += 1;
    batch.push({ rowNo: index + 1, cells });
    if (batch.length >= 500) {
      emit({ type: 'tableRows', rows: batch.splice(0) });
    }
  }

  if (batch.length) {
    emit({ type: 'tableRows', rows: batch });
  }

  emit({
    type: 'tableFinished',
    totalRows: sheetRows.length,
    displayed,
    physicalLines: sheetRows.length,
    fileSize: stat.size,
    truncated,
  });

  return { activeSheetName };
}
