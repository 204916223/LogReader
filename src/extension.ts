import * as path from 'node:path';
import * as vscode from 'vscode';

import { READER_CONFIG_FILE, READER_EDITOR_VIEW_TYPE } from './constants';
import { applyReaderEditorConfig } from './editorConfig';
import { detectReaderMode } from './fileTypes';
import { scanLogFile } from './log/scanner';
import { clampNumber, getReaderConfiguration, getReaderWebviewSettings, parseReaderColorMode } from './settings';
import { scanTableFile } from './table/scanner';
import { getReaderWebviewHtml } from './webviewHtml';
import type { FilterRequest } from './types';

export function activate(context: vscode.ExtensionContext) {
  const openReader = async (uri?: vscode.Uri) => {
    if (!uri) {
      await vscode.commands.executeCommand('workbench.action.newGroupBelow');
    }

    ReaderPanel.createOrShow(context.extensionUri, uri);
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('reader.openFile', openReader),
    vscode.commands.registerCommand('logReader.openFile', openReader),
    vscode.commands.registerCommand('reader.applyEditorConfig', async () => {
      await applyReaderEditorConfig();
      vscode.window.showInformationMessage('Reader editor config applied.');
    }),
    vscode.commands.registerCommand('reader.formatJsonString', formatJsonStringFromSelectionOrClipboard),
    vscode.window.registerCustomEditorProvider(
      READER_EDITOR_VIEW_TYPE,
      new ReaderCustomEditorProvider(context.extensionUri),
      {
        supportsMultipleEditorsPerDocument: true,
        webviewOptions: {
          retainContextWhenHidden: true,
        },
      },
    ),
  );

  applyReaderEditorConfig();

  const configWatcher = vscode.workspace.createFileSystemWatcher(`**/${READER_CONFIG_FILE}`);
  context.subscriptions.push(
    configWatcher,
    configWatcher.onDidCreate(() => applyReaderEditorConfig()),
    configWatcher.onDidChange(() => applyReaderEditorConfig()),
    configWatcher.onDidDelete(() => applyReaderEditorConfig()),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('reader.toolMode')
        || event.affectsConfiguration('reader.jsonViewMode')
        || event.affectsConfiguration('reader.foldedSearchMode')
        || event.affectsConfiguration('reader.sourceInfoMode')
        || event.affectsConfiguration('reader.mergeSameSourceThreshold')
        || event.affectsConfiguration('reader.logFontSize')
        || event.affectsConfiguration('reader.wrapLines')
        || event.affectsConfiguration('reader.color')) {
        ReaderPanel.postSettingsToAll();
      }
    }),
  );
}

export function deactivate() {
  ReaderPanel.disposeAll();
}

async function pickReaderFile(): Promise<vscode.Uri | undefined> {
  const picks = await vscode.window.showOpenDialog({
    canSelectFiles: true,
    canSelectFolders: false,
    canSelectMany: false,
    filters: {
      'Reader files': ['log', 'txt', 'csv', 'tsv', 'xlsx', 'xls', '*'],
      'Log files': ['log', 'txt'],
      'Table files': ['csv', 'tsv', 'xlsx', 'xls'],
      'All files': ['*'],
    },
    title: 'Open file with Reader',
  });

  return picks?.[0];
}

async function formatJsonStringFromSelectionOrClipboard() {
  const source = await readSelectedTextOrClipboard();
  if (!source.trim()) {
    vscode.window.showWarningMessage('Reader: Select or copy a JSON string first.');
    return;
  }

  const parsed = parseJsonFromLooseText(source);
  if (parsed === undefined) {
    vscode.window.showErrorMessage('Reader: No valid JSON object or array found in the selected text or clipboard.');
    return;
  }

  const document = await vscode.workspace.openTextDocument({
    language: 'json',
    content: `${JSON.stringify(parsed, null, 2)}\n`,
  });
  await vscode.window.showTextDocument(document, vscode.ViewColumn.Beside);
}

async function readSelectedTextOrClipboard(): Promise<string> {
  const editor = vscode.window.activeTextEditor;
  if (editor && !editor.selection.isEmpty) {
    return editor.document.getText(editor.selection);
  }

  return vscode.env.clipboard.readText();
}

function parseJsonFromLooseText(source: string): unknown | undefined {
  const trimmed = source.trim();
  const direct = tryParseJsonPossiblyNested(trimmed);
  if (direct !== undefined && (Array.isArray(direct) || isPlainObject(direct))) {
    return direct;
  }

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character !== '{' && character !== '[') {
      continue;
    }

    const fragment = extractBalancedJsonFragment(source, index);
    if (!fragment) {
      continue;
    }

    const parsed = tryParseJsonPossiblyNested(fragment);
    if (parsed !== undefined && (Array.isArray(parsed) || isPlainObject(parsed))) {
      return parsed;
    }
  }

  return undefined;
}

function tryParseJsonPossiblyNested(value: string): unknown | undefined {
  try {
    const parsed = JSON.parse(value);
    if (typeof parsed === 'string') {
      return tryParseJsonPossiblyNested(parsed);
    }
    return parsed;
  } catch (_error) {
    return undefined;
  }
}

function extractBalancedJsonFragment(source: string, startIndex: number): string | undefined {
  const opener = source[startIndex];
  const closer = opener === '{' ? '}' : ']';
  const stack = [closer];
  let inString = false;
  let escaped = false;

  for (let index = startIndex + 1; index < source.length; index += 1) {
    const character = source[index];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (character === '\\') {
        escaped = true;
      } else if (character === '"') {
        inString = false;
      }
      continue;
    }

    if (character === '"') {
      inString = true;
      continue;
    }
    if (character === '{') {
      stack.push('}');
      continue;
    }
    if (character === '[') {
      stack.push(']');
      continue;
    }
    if (character === '}' || character === ']') {
      if (stack.pop() !== character) {
        return undefined;
      }
      if (!stack.length) {
        return source.slice(startIndex, index + 1);
      }
    }
  }

  return undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

class ReaderCustomEditorProvider implements vscode.CustomReadonlyEditorProvider {
  constructor(private readonly extensionUri: vscode.Uri) {}

  async openCustomDocument(uri: vscode.Uri): Promise<vscode.CustomDocument> {
    return { uri, dispose: () => undefined };
  }

  async resolveCustomEditor(document: vscode.CustomDocument, webviewPanel: vscode.WebviewPanel): Promise<void> {
    ReaderPanel.attachToWebviewPanel(this.extensionUri, document.uri, webviewPanel);
  }
}

class ReaderPanel {
  private static readonly panels = new Map<string, ReaderPanel>();
  private static nextPanelId = 1;
  private readonly panel: vscode.WebviewPanel;
  private readonly disposables: vscode.Disposable[] = [];
  private currentRun = 0;
  private tableSheetName: string | undefined;

  static createOrShow(extensionUri: vscode.Uri, fileUri?: vscode.Uri) {
    const panelId = `${fileUri?.fsPath ?? 'empty'}#${ReaderPanel.nextPanelId++}`;

    const panel = vscode.window.createWebviewPanel(
      'reader',
      fileUri ? `Reader: ${path.basename(fileUri.fsPath)}` : 'Reader',
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
      },
    );

    const reader = new ReaderPanel(extensionUri, fileUri, panelId, panel);
    ReaderPanel.panels.set(panelId, reader);
  }

  static attachToWebviewPanel(extensionUri: vscode.Uri, fileUri: vscode.Uri, panel: vscode.WebviewPanel) {
    const panelId = `${fileUri.fsPath}#custom#${ReaderPanel.nextPanelId++}`;
    panel.title = `Reader: ${path.basename(fileUri.fsPath)}`;
    const reader = new ReaderPanel(extensionUri, fileUri, panelId, panel);
    ReaderPanel.panels.set(panelId, reader);
  }

  static disposeAll() {
    for (const panel of ReaderPanel.panels.values()) {
      panel.dispose();
    }
    ReaderPanel.panels.clear();
  }

  static postSettingsToAll() {
    for (const panel of ReaderPanel.panels.values()) {
      panel.postSettings();
    }
  }

  private constructor(
    private readonly extensionUri: vscode.Uri,
    private fileUri: vscode.Uri | undefined,
    private readonly panelId: string,
    panel: vscode.WebviewPanel,
  ) {
    this.panel = panel;
    this.panel.webview.options = { enableScripts: true };
    this.panel.webview.html = this.getHtml();

    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
    this.panel.webview.onDidReceiveMessage((message) => {
      if (message?.type === 'ready') {
        this.scan({});
      }
      if (message?.type === 'filter') {
        this.scan(message.filter ?? {});
      }
      if (message?.type === 'openFile') {
        this.openLogFile();
      }
      if (message?.type === 'revealFile') {
        if (this.fileUri) {
          vscode.commands.executeCommand('revealFileInOS', this.fileUri);
        }
      }
      if (message?.type === 'copyText') {
        vscode.env.clipboard.writeText(String(message.text ?? ''));
      }
      if (message?.type === 'requestPaste') {
        vscode.env.clipboard.readText().then((text) => {
          this.panel.webview.postMessage({ type: 'pasteText', text });
        });
      }
      if (message?.type === 'selectTableSheet') {
        this.tableSheetName = typeof message.sheetName === 'string' ? message.sheetName : undefined;
        this.scan({});
      }
      if (message?.type === 'updateReaderSetting') {
        this.updateReaderSetting(String(message.key ?? ''), message.value);
      }
    }, null, this.disposables);

  }

  private postSettings() {
    this.panel.webview.postMessage({
      type: 'readerSettings',
      settings: getReaderWebviewSettings(),
    });
  }

  private updateReaderSetting(key: string, value: unknown) {
    const config = vscode.workspace.getConfiguration('reader', this.fileUri);
    if (key === 'toolMode') {
      const mode = value === 'edit' ? 'edit' : 'read';
      config.update('toolMode', mode, vscode.ConfigurationTarget.Workspace);
      return;
    }
    if (key === 'jsonViewMode') {
      const mode = value === 'side' ? 'side' : 'modal';
      config.update('jsonViewMode', mode, vscode.ConfigurationTarget.Workspace);
      return;
    }
    if (key === 'foldedSearchMode') {
      const mode = value === 'skip' || value === 'expand' ? value : 'block';
      config.update('foldedSearchMode', mode, vscode.ConfigurationTarget.Workspace);
      return;
    }
    if (key === 'sourceInfoMode') {
      const mode = value === 'hide' ? 'hide' : 'show';
      config.update('sourceInfoMode', mode, vscode.ConfigurationTarget.Workspace);
      return;
    }
    if (key === 'mergeSameSourceThreshold') {
      const threshold = clampNumber(Number(value), 0, 10000, 0);
      config.update('mergeSameSourceThreshold', Math.floor(threshold), vscode.ConfigurationTarget.Workspace);
      return;
    }
    if (key === 'logFontSize') {
      const size = clampNumber(Number(value), 10, 28, 13);
      config.update('logFontSize', size, vscode.ConfigurationTarget.Workspace);
      return;
    }
    if (key === 'wrapLines') {
      config.update('wrapLines', value === true, vscode.ConfigurationTarget.Workspace);
      return;
    }
    if (key === 'color.INFO' || key === 'color.WARNING' || key === 'color.ERROR') {
      const mode = parseReaderColorMode(value, 'text');
      const configKey = key === 'color.INFO'
        ? 'color.info'
        : key === 'color.WARNING'
          ? 'color.warning'
          : 'color.error';
      config.update(configKey, mode, vscode.ConfigurationTarget.Workspace);
    }
  }

  private dispose() {
    this.currentRun += 1;
    ReaderPanel.panels.delete(this.panelId);
    while (this.disposables.length) {
      this.disposables.pop()?.dispose();
    }
  }

  private async scan(rawFilter: Partial<FilterRequest>) {
    const run = ++this.currentRun;
    const maxRows = getReaderConfiguration('maxRows', 200000);
    const readChunkSize = getReaderConfiguration('readChunkSize', 1024 * 1024);

    if (!this.fileUri) {
      this.panel.webview.postMessage({ type: 'empty' });
      return;
    }

    const readerMode = detectReaderMode(this.fileUri.fsPath);
    if (readerMode === 'table') {
      await this.scanTable(run, maxRows, readChunkSize);
      return;
    }

    await this.scanLog(run, maxRows, readChunkSize, rawFilter);
  }

  private async scanLog(run: number, maxRows: number, readChunkSize: number, filter: Partial<FilterRequest>) {
    if (!this.fileUri) {
      return;
    }

    try {
      await scanLogFile({
        filePath: this.fileUri.fsPath,
        maxRows,
        readChunkSize,
        filter,
        emit: (message) => this.panel.webview.postMessage(message),
        isCancelled: () => run !== this.currentRun,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.panel.webview.postMessage({ type: 'scanFailed', message });
      vscode.window.showErrorMessage(`Reader failed to open ${this.fileUri.fsPath}: ${message}`);
    }
  }

  private async scanTable(run: number, maxRows: number, readChunkSize: number) {
    if (!this.fileUri) {
      return;
    }

    const filePath = this.fileUri.fsPath;
    try {
      const result = await scanTableFile({
        filePath,
        maxRows,
        readChunkSize,
        selectedSheetName: this.tableSheetName,
        emit: (message) => this.panel.webview.postMessage(message),
        isCancelled: () => run !== this.currentRun,
      });
      if (result.activeSheetName) {
        this.tableSheetName = result.activeSheetName;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.panel.webview.postMessage({ type: 'scanFailed', message });
      vscode.window.showErrorMessage(`Reader failed to open ${filePath}: ${message}`);
    }
  }

  private async openLogFile() {
    const target = await pickReaderFile();
    if (!target) {
      return;
    }

    this.fileUri = target;
    this.tableSheetName = undefined;
    this.panel.title = `Reader: ${path.basename(target.fsPath)}`;
    this.panel.webview.postMessage({ type: 'fileChanging' });
    this.scan({});
  }

  private getHtml(): string {
    return getReaderWebviewHtml({
      nonce: getNonce(),
      cspSource: this.panel.webview.cspSource,
      initialSettings: getReaderWebviewSettings(),
    });
  }
}

function getNonce() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let text = '';
  for (let i = 0; i < 32; i += 1) {
    text += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return text;
}
