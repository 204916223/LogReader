import * as vscode from 'vscode';
import { READER_CONFIG_FILE, READER_EDITOR_VIEW_TYPE } from './constants';
import type { DefaultEditorChoice } from './types';

const DEFAULT_EDITOR_ASSOCIATIONS: Record<string, DefaultEditorChoice> = {
  '*.xlsx': 'reader',
  '*.xls': 'reader',
};
const SUPPORTED_READER_EDITOR_PATTERNS = new Set(['*.log', '*.txt', '*.csv', '*.tsv', '*.xlsx', '*.xls']);

export async function applyReaderEditorConfig() {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders?.length) {
    return;
  }

  await Promise.all(folders.map(async (folder) => {
    const configured = await readReaderEditorConfig(folder);
    const associations = {
      ...DEFAULT_EDITOR_ASSOCIATIONS,
      ...configured,
    };

    await updateWorkbenchEditorAssociations(folder.uri, associations);
  }));
}

async function readReaderEditorConfig(folder: vscode.WorkspaceFolder): Promise<Record<string, DefaultEditorChoice>> {
  const configUri = vscode.Uri.joinPath(folder.uri, READER_CONFIG_FILE);
  try {
    const raw = await vscode.workspace.fs.readFile(configUri);
    return parseReaderEditorConfig(Buffer.from(raw).toString('utf8'));
  } catch (error) {
    if (isFileNotFoundError(error)) {
      return {};
    }

    const message = error instanceof Error ? error.message : String(error);
    vscode.window.showWarningMessage(`Reader failed to read ${READER_CONFIG_FILE}: ${message}`);
    return {};
  }
}

function parseReaderEditorConfig(raw: string): Record<string, DefaultEditorChoice> {
  const parsed = JSON.parse(raw) as {
    defaultEditors?: Record<string, string>;
    reader?: string[];
    vscode?: string[];
    openWithReader?: string[];
    openWithVSCode?: string[];
  };
  const result: Record<string, DefaultEditorChoice> = {};

  for (const [pattern, choice] of Object.entries(parsed.defaultEditors ?? {})) {
    if (!isDefaultEditorChoice(choice)) {
      continue;
    }
    result[normalizeFilenamePattern(pattern)] = choice;
  }

  for (const pattern of parsed.reader ?? parsed.openWithReader ?? []) {
    result[normalizeFilenamePattern(pattern)] = 'reader';
  }
  for (const pattern of parsed.vscode ?? parsed.openWithVSCode ?? []) {
    result[normalizeFilenamePattern(pattern)] = 'vscode';
  }

  return result;
}

async function updateWorkbenchEditorAssociations(
  folderUri: vscode.Uri,
  associations: Record<string, DefaultEditorChoice>,
) {
  const config = vscode.workspace.getConfiguration('workbench', folderUri);
  const current = config.get<Record<string, string>>('editorAssociations') ?? {};
  const next = { ...current };

  for (const [pattern, choice] of Object.entries(associations)) {
    const normalizedPattern = normalizeFilenamePattern(pattern);
    next[normalizedPattern] = choice === 'reader' && SUPPORTED_READER_EDITOR_PATTERNS.has(normalizedPattern)
      ? READER_EDITOR_VIEW_TYPE
      : 'default';
  }

  await config.update('editorAssociations', next, vscode.ConfigurationTarget.WorkspaceFolder);
}

function isDefaultEditorChoice(value: string): value is DefaultEditorChoice {
  return value === 'reader' || value === 'vscode';
}

function normalizeFilenamePattern(pattern: string): string {
  const trimmed = pattern.trim();
  if (!trimmed) {
    return trimmed;
  }
  if (trimmed.includes('*') || trimmed.includes('/') || trimmed.includes('\\')) {
    return trimmed;
  }
  return trimmed.startsWith('.') ? `*${trimmed}` : `*.${trimmed}`;
}

function isFileNotFoundError(error: unknown): boolean {
  if (error instanceof vscode.FileSystemError) {
    return error.code === 'FileNotFound';
  }
  return error instanceof Error && /FileNotFound|ENOENT/i.test(error.message);
}
