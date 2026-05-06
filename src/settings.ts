import * as vscode from 'vscode';
import type {
  ReaderColorMode,
  ReaderFoldedSearchMode,
  ReaderJsonViewMode,
  ReaderSourceInfoMode,
  ReaderToolMode,
  ReaderWebviewSettings,
} from './types';

export function getReaderConfiguration(key: 'maxRows' | 'readChunkSize', defaultValue: number): number {
  const readerConfiguration = vscode.workspace.getConfiguration('reader');
  const readerInspection = readerConfiguration.inspect<number>(key);
  if (hasConfiguredValue(readerInspection)) {
    return readerConfiguration.get<number>(key, defaultValue);
  }

  return vscode.workspace.getConfiguration('logReader').get<number>(key, defaultValue);
}

export function getReaderWebviewSettings(): ReaderWebviewSettings {
  const config = vscode.workspace.getConfiguration('reader');
  return {
    toolMode: config.get<ReaderToolMode>('toolMode', 'read') === 'edit' ? 'edit' : 'read',
    jsonViewMode: parseReaderJsonViewMode(config.get<string>('jsonViewMode'), 'modal'),
    foldedSearchMode: parseReaderFoldedSearchMode(config.get<string>('foldedSearchMode'), 'block'),
    sourceInfoMode: parseReaderSourceInfoMode(config.get<string>('sourceInfoMode'), 'show'),
    mergeSameSourceThreshold: Math.floor(clampNumber(config.get<number>('mergeSameSourceThreshold', 0), 0, 10000, 0)),
    logFontSize: clampNumber(config.get<number>('logFontSize', 13), 10, 28, 13),
    wrapLines: config.get<boolean>('wrapLines', false),
    colorModes: {
      INFO: parseReaderColorMode(config.get<string>('color.info'), 'text'),
      WARNING: parseReaderColorMode(config.get<string>('color.warning'), 'text'),
      ERROR: parseReaderColorMode(config.get<string>('color.error'), 'text'),
    },
  };
}

export function parseReaderColorMode(value: unknown, fallback: ReaderColorMode): ReaderColorMode {
  return value === 'none' || value === 'text' || value === 'row' ? value : fallback;
}

export function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function parseReaderJsonViewMode(value: unknown, fallback: ReaderJsonViewMode): ReaderJsonViewMode {
  return value === 'modal' || value === 'side' ? value : fallback;
}

function parseReaderFoldedSearchMode(value: unknown, fallback: ReaderFoldedSearchMode): ReaderFoldedSearchMode {
  return value === 'skip' || value === 'expand' || value === 'block' ? value : fallback;
}

function parseReaderSourceInfoMode(value: unknown, fallback: ReaderSourceInfoMode): ReaderSourceInfoMode {
  return value === 'show' || value === 'hide' ? value : fallback;
}

function hasConfiguredValue<T>(inspection: {
  globalValue?: T;
  workspaceValue?: T;
  workspaceFolderValue?: T;
  globalLanguageValue?: T;
  workspaceLanguageValue?: T;
  workspaceFolderLanguageValue?: T;
} | undefined): boolean {
  if (!inspection) {
    return false;
  }

  return [
    inspection.globalValue,
    inspection.workspaceValue,
    inspection.workspaceFolderValue,
    inspection.globalLanguageValue,
    inspection.workspaceLanguageValue,
    inspection.workspaceFolderLanguageValue,
  ].some((value) => value !== undefined);
}
