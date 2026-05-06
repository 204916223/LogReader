export type Level = 'TRACE' | 'DEBUG' | 'INFO' | 'WARNING' | 'WARN' | 'ERROR' | 'FATAL' | 'UNKNOWN';

export type LogLine = {
  lineNo: number;
  timestamp?: string;
  timestampMs?: number;
  timeOfDayMs?: number;
  level: Level;
  text: string;
  message: string;
};

export type FilterRequest = {
  includeTags: string[];
  excludeTags: string[];
  caseSensitive: boolean;
  startTime: string;
  endTime: string;
};

export type TimeBoundary = {
  kind: 'absolute' | 'timeOfDay';
  value: number;
};

export type NormalizedFilter = FilterRequest & {
  includeNeedles: string[];
  excludeNeedles: string[];
  startBoundary?: TimeBoundary;
  endBoundary?: TimeBoundary;
};

export type ReaderMode = 'log' | 'table';
export type TableKind = 'csv' | 'tsv' | 'xlsx' | 'xls' | 'unknown';
export type DefaultEditorChoice = 'reader' | 'vscode';
export type ReaderColorMode = 'none' | 'text' | 'row';
export type ReaderToolMode = 'read' | 'edit';
export type ReaderJsonViewMode = 'modal' | 'side';
export type ReaderFoldedSearchMode = 'skip' | 'expand' | 'block';
export type ReaderSourceInfoMode = 'show' | 'hide';

export type ReaderWebviewSettings = {
  toolMode: ReaderToolMode;
  jsonViewMode: ReaderJsonViewMode;
  foldedSearchMode: ReaderFoldedSearchMode;
  sourceInfoMode: ReaderSourceInfoMode;
  mergeSameSourceThreshold: number;
  logFontSize: number;
  wrapLines: boolean;
  colorModes: {
    INFO: ReaderColorMode;
    WARNING: ReaderColorMode;
    ERROR: ReaderColorMode;
  };
};
