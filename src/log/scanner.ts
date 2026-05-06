import * as fs from 'node:fs';
import * as readline from 'node:readline';
import { inheritLogContext, matches, normalizeFilter, parseLine } from './parser';
import type { FilterRequest, Level, LogLine } from '../types';

export type LogScannerMessage =
  | { type: 'scanStarted'; filePath: string; readerMode: 'log'; maxRows: number }
  | { type: 'scanProgress'; scanned: number; matched: number; displayed: number; bytesRead: number; fileSize: number }
  | { type: 'rows'; rows: LogLine[] }
  | {
      type: 'scanFinished';
      scanned: number;
      matched: number;
      displayed: number;
      totalLines: number;
      fileSize: number;
      levels: Record<string, number>;
      minTime?: string;
      maxTime?: string;
      truncated: boolean;
    };

export type LogScanOptions = {
  filePath: string;
  maxRows: number;
  readChunkSize: number;
  filter: Partial<FilterRequest>;
  emit: (message: LogScannerMessage) => void;
  isCancelled: () => boolean;
};

export async function scanLogFile(options: LogScanOptions): Promise<void> {
  const {
    filePath,
    maxRows,
    readChunkSize,
    emit,
    isCancelled,
  } = options;
  const filter = normalizeFilter(options.filter);

  emit({
    type: 'scanStarted',
    filePath,
    readerMode: 'log',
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

  const batch: LogLine[] = [];
  const levels = new Map<Level, number>();
  let lineNo = 0;
  let matched = 0;
  let displayed = 0;
  let scanned = 0;
  let lastProgressAt = 0;
  let lastRowsAt = 0;
  let minTime: string | undefined;
  let maxTime: string | undefined;
  let truncated = false;
  let lastTimedLine: LogLine | undefined;
  const emitProgress = (force = false) => {
    const now = Date.now();
    if (!force && now - lastProgressAt < 250) {
      return;
    }

    lastProgressAt = now;
    emit({
      type: 'scanProgress',
      scanned,
      matched,
      displayed,
      bytesRead: stream.bytesRead,
      fileSize: stat.size,
    });
  };
  const flushRows = (force = false) => {
    if (!batch.length) {
      return;
    }

    const now = Date.now();
    if (!force && batch.length < 1000 && now - lastRowsAt < 250) {
      return;
    }

    lastRowsAt = now;
    emit({ type: 'rows', rows: batch.splice(0) });
  };

  try {
    for await (const text of rl) {
      if (isCancelled()) {
        rl.close();
        stream.destroy();
        return;
      }

      lineNo += 1;
      scanned += 1;
      if (scanned % 5000 === 0) {
        flushRows();
        emitProgress();
      }
      let parsed = parseLine(lineNo, text);
      if (!parsed.timestamp && lastTimedLine && parsed.message.trim()) {
        parsed = inheritLogContext(parsed, lastTimedLine);
      }
      levels.set(parsed.level, (levels.get(parsed.level) ?? 0) + 1);

      if (parsed.timestamp) {
        lastTimedLine = parsed;
        minTime ??= parsed.timestamp;
        maxTime = parsed.timestamp;
      }

      if (!matches(parsed, filter)) {
        continue;
      }

      matched += 1;
      if (displayed >= maxRows) {
        truncated = true;
        continue;
      }

      displayed += 1;
      batch.push(parsed);
      if (batch.length >= 1000) {
        flushRows(true);
        emitProgress(true);
      }
    }
  } finally {
    rl.close();
  }

  if (isCancelled()) {
    return;
  }

  flushRows(true);

  emitProgress(true);
  emit({
    type: 'scanFinished',
    scanned,
    matched,
    displayed,
    totalLines: lineNo,
    fileSize: stat.size,
    levels: Object.fromEntries(levels),
    minTime,
    maxTime,
    truncated,
  });
}
