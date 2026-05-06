import type { FilterRequest, Level, LogLine, NormalizedFilter, TimeBoundary } from '../types';

const TIMESTAMP_SOURCE = '\\d{4}[-/]\\d{2}[-/]\\d{2}[ T]\\d{2}:\\d{2}:\\d{2}(?:[\\.,]\\d{1,6})?';
const SHORT_TIMESTAMP_SOURCE = '\\d{2}[-/]\\d{2}[ T]\\d{2}:\\d{2}:\\d{2}(?:[\\.,]\\d{1,6})?';
const UNIX_TIMESTAMP_SOURCE = '\\d{10}(?:\\.\\d{1,9})?';
const LEVEL_SOURCE = 'TRACE|DEBUG|INFO|WARNING|WARN|ERROR|ERR|FATAL|I|W|E|D|T|F';
const GLOG_PATTERN = /^([IWEFDT])(\d{2})(\d{2})\s+(\d{2}:\d{2}:\d{2}(?:[\.,]\d{1,6})?)\s+\d+\s+([^\]]+?:\d+)\]\s*(.*)$/i;
const LOG_PATTERNS: Array<{ pattern: RegExp; timestamp: number; level?: number; message: number }> = [
  { pattern: new RegExp(`^\\[\\s*(${LEVEL_SOURCE})\\s*\\]\\s+\\[(${UNIX_TIMESTAMP_SOURCE})\\]\\s*:?\\s*(.*)$`, 'i'), timestamp: 2, level: 1, message: 3 },
  { pattern: new RegExp(`^\\[(${UNIX_TIMESTAMP_SOURCE})\\]\\s+\\[\\s*(${LEVEL_SOURCE})\\s*\\]\\s*:?\\s*(.*)$`, 'i'), timestamp: 1, level: 2, message: 3 },
  { pattern: new RegExp(`^(${UNIX_TIMESTAMP_SOURCE})\\s+\\[?\\s*(${LEVEL_SOURCE})\\s*\\]?\\s*:?\\s*(.*)$`, 'i'), timestamp: 1, level: 2, message: 3 },
  { pattern: new RegExp(`^\\[(${TIMESTAMP_SOURCE})\\]-\\[(${LEVEL_SOURCE})\\]\\s?(.*)$`, 'i'), timestamp: 1, level: 2, message: 3 },
  { pattern: new RegExp(`^(${TIMESTAMP_SOURCE})\\]-\\[(${LEVEL_SOURCE})\\]\\s?(.*)$`, 'i'), timestamp: 1, level: 2, message: 3 },
  { pattern: new RegExp(`^\\[(${TIMESTAMP_SOURCE})\\]\\s*\\[(${LEVEL_SOURCE})\\]\\s*(.*)$`, 'i'), timestamp: 1, level: 2, message: 3 },
  { pattern: new RegExp(`^\\[(${TIMESTAMP_SOURCE})\\]\\s+(${LEVEL_SOURCE})\\s*[-:]?\\s*(.*)$`, 'i'), timestamp: 1, level: 2, message: 3 },
  { pattern: new RegExp(`^(${TIMESTAMP_SOURCE})\\s+\\[?(${LEVEL_SOURCE})\\]?\\s*[-:]?\\s*(.*)$`, 'i'), timestamp: 1, level: 2, message: 3 },
  { pattern: new RegExp(`^\\[?(${LEVEL_SOURCE})\\]?\\s+\\[?(${TIMESTAMP_SOURCE})\\]?\\s*[-:]?\\s*(.*)$`, 'i'), timestamp: 2, level: 1, message: 3 },
  { pattern: new RegExp(`^(${TIMESTAMP_SOURCE})\\s+(.*)$`, 'i'), timestamp: 1, message: 2 },
  { pattern: new RegExp(`^(${SHORT_TIMESTAMP_SOURCE})\\s+\\[?(${LEVEL_SOURCE})\\]?\\s*[-:]?\\s*(.*)$`, 'i'), timestamp: 1, level: 2, message: 3 },
  { pattern: new RegExp(`^(${SHORT_TIMESTAMP_SOURCE})\\s+(.*)$`, 'i'), timestamp: 1, message: 2 },
];
const EMBEDDED_LOG_PATTERN = new RegExp(`\\[(${TIMESTAMP_SOURCE})\\]\\s*-\\s*\\[(${LEVEL_SOURCE})\\]\\s?(.*)$`, 'i');

export function parseLine(lineNo: number, text: string): LogLine {
  const cleanText = stripAnsiSequences(text);
  const glogMatch = GLOG_PATTERN.exec(cleanText);
  if (glogMatch) {
    const timestamp = normalizeTimestampToMilliseconds(normalizeTimestamp(`${glogMatch[2]}-${glogMatch[3]} ${glogMatch[4]}`));
    const level = normalizeLevel(glogMatch[1]);
    const message = appendSourceMarker(glogMatch[6] ?? '', glogMatch[5]);
    const parsedTime = parseLogTimestamp(timestamp);
    return {
      lineNo,
      timestamp,
      timestampMs: parsedTime?.timestampMs,
      timeOfDayMs: parsedTime?.timeOfDayMs,
      level,
      text: cleanText,
      message,
    };
  }

  for (const entry of LOG_PATTERNS) {
    const match = entry.pattern.exec(cleanText);
    if (!match) {
      continue;
    }

    const timestamp = normalizeTimestamp(match[entry.timestamp]);
    const level = normalizeLevel(entry.level === undefined ? undefined : match[entry.level]);
    const message = match[entry.message] ?? '';
    const parsedTime = parseLogTimestamp(timestamp);
    return {
      lineNo,
      timestamp,
      timestampMs: parsedTime?.timestampMs,
      timeOfDayMs: parsedTime?.timeOfDayMs,
      level,
      text: cleanText,
      message,
    };
  }

  const embeddedMatch = EMBEDDED_LOG_PATTERN.exec(cleanText);
  if (embeddedMatch) {
    const timestamp = normalizeTimestamp(embeddedMatch[1]);
    const level = normalizeLevel(embeddedMatch[2]);
    const prefix = cleanText.slice(0, embeddedMatch.index).trimEnd();
    const suffix = embeddedMatch[3] ?? '';
    const message = prefix ? `${prefix} ${suffix}` : suffix;
    const parsedTime = parseLogTimestamp(timestamp);
    return {
      lineNo,
      timestamp,
      timestampMs: parsedTime?.timestampMs,
      timeOfDayMs: parsedTime?.timeOfDayMs,
      level,
      text: cleanText,
      message,
    };
  }

  return { lineNo, level: 'UNKNOWN', text: cleanText, message: cleanText };
}

export function inheritLogContext(line: LogLine, context: LogLine): LogLine {
  return {
    ...line,
    timestamp: context.timestamp,
    timestampMs: context.timestampMs,
    timeOfDayMs: context.timeOfDayMs,
    level: context.level,
  };
}

export function normalizeFilter(filter: Partial<FilterRequest>): NormalizedFilter {
  const normalized: FilterRequest = {
    includeTags: filter.includeTags ?? [],
    excludeTags: filter.excludeTags ?? [],
    caseSensitive: filter.caseSensitive ?? false,
    startTime: filter.startTime ?? '',
    endTime: filter.endTime ?? '',
  };

  return {
    ...normalized,
    includeNeedles: normalized.includeTags.map((tag) => normalizeNeedle(tag, normalized.caseSensitive)).filter(Boolean),
    excludeNeedles: normalized.excludeTags.map((tag) => normalizeNeedle(tag, normalized.caseSensitive)).filter(Boolean),
    startBoundary: parseTimeBoundary(normalized.startTime, 'start'),
    endBoundary: parseTimeBoundary(normalized.endTime, 'end'),
  };
}

export function matches(line: LogLine, filter: NormalizedFilter): boolean {
  if ((filter.startBoundary !== undefined || filter.endBoundary !== undefined) && line.timestampMs === undefined) {
    return false;
  }
  if (filter.startBoundary !== undefined && isBeforeBoundary(line, filter.startBoundary)) {
    return false;
  }
  if (filter.endBoundary !== undefined && isAfterBoundary(line, filter.endBoundary)) {
    return false;
  }

  const haystack = filter.caseSensitive ? line.text : line.text.toLowerCase();
  if (filter.includeNeedles.length && !filter.includeNeedles.some((needle) => haystack.includes(needle))) {
    return false;
  }
  if (filter.excludeNeedles.some((needle) => haystack.includes(needle))) {
    return false;
  }

  return true;
}

function stripAnsiSequences(value: string): string {
  return value.replace(/\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g, '');
}

function normalizeLevel(value: string | undefined): Level {
  const level = value?.trim().toUpperCase();
  if (level === 'I') return 'INFO';
  if (level === 'W') return 'WARNING';
  if (level === 'E' || level === 'ERR') return 'ERROR';
  if (level === 'D') return 'DEBUG';
  if (level === 'T') return 'TRACE';
  if (level === 'F') return 'FATAL';
  if (
    level === 'TRACE' ||
    level === 'DEBUG' ||
    level === 'INFO' ||
    level === 'WARNING' ||
    level === 'WARN' ||
    level === 'ERROR' ||
    level === 'FATAL'
  ) {
    return level;
  }

  return 'UNKNOWN';
}

function appendSourceMarker(message: string, source: string): string {
  const marker = source.trim();
  const content = message.trim();
  if (!marker) {
    return content;
  }

  return content ? `${content} (${marker})` : `(${marker})`;
}

function normalizeTimestampToMilliseconds(value: string): string {
  return value.replace(/(\.\d{3})\d+$/, '$1');
}

function normalizeTimestamp(value: string): string {
  const trimmed = value.trim().replace(/\//g, '-').replace(',', '.');
  const unixTime = parseUnixTimestampMs(trimmed);
  if (unixTime !== undefined) {
    return formatLocalTimestamp(unixTime);
  }
  if (/^\d{2}-\d{2}[ T]/.test(trimmed)) {
    return `${new Date().getFullYear()}-${trimmed}`;
  }

  return trimmed;
}

function parseUnixTimestampMs(value: string): number | undefined {
  if (!/^\d{10}(?:\.\d{1,9})?$/.test(value)) {
    return undefined;
  }

  const seconds = Number(value);
  if (!Number.isFinite(seconds)) {
    return undefined;
  }

  return Math.trunc(seconds * 1000);
}

function formatLocalTimestamp(timestampMs: number): string {
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const pad = (value: number, size = 2) => String(value).padStart(size, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} `
    + `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

function normalizeNeedle(value: string, caseSensitive: boolean): string {
  const trimmed = value.trim();
  return caseSensitive ? trimmed : trimmed.toLowerCase();
}

function isBeforeBoundary(line: LogLine, boundary: TimeBoundary): boolean {
  if (boundary.kind === 'absolute') {
    return line.timestampMs !== undefined && line.timestampMs < boundary.value;
  }

  return line.timeOfDayMs !== undefined && line.timeOfDayMs < boundary.value;
}

function isAfterBoundary(line: LogLine, boundary: TimeBoundary): boolean {
  if (boundary.kind === 'absolute') {
    return line.timestampMs !== undefined && line.timestampMs > boundary.value;
  }

  return line.timeOfDayMs !== undefined && line.timeOfDayMs > boundary.value;
}

function parseTimeBoundary(value: string, side: 'start' | 'end'): TimeBoundary | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  const absolute = parseDateTimeBoundary(trimmed, side) ?? parseLogTimestamp(trimmed)?.timestampMs;
  if (absolute !== undefined) {
    return { kind: 'absolute', value: absolute };
  }

  const timeOfDay = parseFuzzyTimeOfDay(trimmed, side);
  if (timeOfDay === undefined) {
    return undefined;
  }

  return { kind: 'timeOfDay', value: timeOfDay };
}

function parseDateTimeBoundary(value: string, side: 'start' | 'end'): number | undefined {
  const match = /^(\d{4})[-/](\d{2})[-/](\d{2})(?:[ T](\d{1,2})(?::(\d{1,2}))?(?::(\d{1,2})(?:[\.,](\d{1,6}))?)?)?$/.exec(value);
  if (!match) {
    return undefined;
  }

  const [, year, month, day, hourText, minuteText, secondText, msText] = match;
  const yearNumber = Number(year);
  const monthNumber = Number(month);
  const dayNumber = Number(day);
  if (monthNumber < 1 || monthNumber > 12 || dayNumber < 1 || dayNumber > 31) {
    return undefined;
  }

  const hour = hourText === undefined ? side === 'end' ? 23 : 0 : Number(hourText);
  const minute = minuteText === undefined ? side === 'end' ? 59 : 0 : Number(minuteText);
  const second = secondText === undefined ? side === 'end' ? 59 : 0 : Number(secondText);
  const ms = msText === undefined ? side === 'end' ? 999 : 0 : Number(msText.slice(0, 3).padEnd(3, '0'));

  if (hour > 23 || minute > 59 || second > 59) {
    return undefined;
  }

  return new Date(yearNumber, monthNumber - 1, dayNumber, hour, minute, second, ms).getTime();
}

function parseFuzzyTimeOfDay(value: string, side: 'start' | 'end'): number | undefined {
  const match = /^(\d{1,2})(?::(\d{1,2}))?(?::(\d{1,2})(?:\.(\d{1,3}))?)?$/.exec(value);
  if (!match) {
    return undefined;
  }

  const hour = Number(match[1]);
  const minuteText = match[2];
  const secondText = match[3];
  const msText = match[4];
  const minute = minuteText === undefined ? undefined : Number(minuteText);
  const second = secondText === undefined ? undefined : Number(secondText);

  if (hour > 23 || (minute !== undefined && minute > 59) || (second !== undefined && second > 59)) {
    return side === 'end' ? undefined : Number.POSITIVE_INFINITY;
  }

  const resolvedMinute = minute ?? (side === 'end' ? 59 : 0);
  const resolvedSecond = second ?? (side === 'end' ? 59 : 0);
  const resolvedMs = msText === undefined
    ? side === 'end' ? 999 : 0
    : Number(msText.padEnd(3, '0'));

  return ((hour * 60 + resolvedMinute) * 60 + resolvedSecond) * 1000 + resolvedMs;
}

function parseLogTimestamp(value: string): { timestampMs: number; timeOfDayMs: number } | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:[\.,](\d{1,6}))?$/.exec(value.trim().replace(/\//g, '-'));
  if (!match) {
    return undefined;
  }

  const [, year, month, day, hour, minute, second, ms = '0'] = match;
  const hourNumber = Number(hour);
  const minuteNumber = Number(minute);
  const secondNumber = Number(second);
  const msNumber = Number(ms.slice(0, 3).padEnd(3, '0'));
  return {
    timestampMs: new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      hourNumber,
      minuteNumber,
      secondNumber,
      msNumber,
    ).getTime(),
    timeOfDayMs: ((hourNumber * 60 + minuteNumber) * 60 + secondNumber) * 1000 + msNumber,
  };
}
