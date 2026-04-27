import * as fs from 'node:fs';
import * as path from 'node:path';
import * as readline from 'node:readline';
import readXlsxFile from 'read-excel-file/node';
import * as vscode from 'vscode';

type Level = 'TRACE' | 'DEBUG' | 'INFO' | 'WARNING' | 'WARN' | 'ERROR' | 'FATAL' | 'UNKNOWN';

type LogLine = {
  lineNo: number;
  timestamp?: string;
  timestampMs?: number;
  timeOfDayMs?: number;
  level: Level;
  text: string;
  message: string;
};

type FilterRequest = {
  includeTags: string[];
  excludeTags: string[];
  caseSensitive: boolean;
  startTime: string;
  endTime: string;
};

type NormalizedFilter = FilterRequest & {
  includeNeedles: string[];
  excludeNeedles: string[];
  startBoundary?: TimeBoundary;
  endBoundary?: TimeBoundary;
};

type TimeBoundary = {
  kind: 'absolute' | 'timeOfDay';
  value: number;
};

type ReaderMode = 'log' | 'table';
type TableKind = 'csv' | 'tsv' | 'xlsx' | 'xls' | 'unknown';

const TIMESTAMP_SOURCE = '\\d{4}[-/]\\d{2}[-/]\\d{2}[ T]\\d{2}:\\d{2}:\\d{2}(?:[\\.,]\\d{1,6})?';
const SHORT_TIMESTAMP_SOURCE = '\\d{2}[-/]\\d{2}[ T]\\d{2}:\\d{2}:\\d{2}(?:[\\.,]\\d{1,6})?';
const LEVEL_SOURCE = 'TRACE|DEBUG|INFO|WARNING|WARN|ERROR|ERR|FATAL|I|W|E|D|T|F';
const LOG_PATTERNS: Array<{ pattern: RegExp; timestamp: number; level?: number; message: number }> = [
  { pattern: new RegExp(`^\\[(${TIMESTAMP_SOURCE})\\]-\\[(${LEVEL_SOURCE})\\]\\s?(.*)$`), timestamp: 1, level: 2, message: 3 },
  { pattern: new RegExp(`^\\[(${TIMESTAMP_SOURCE})\\]\\s*\\[(${LEVEL_SOURCE})\\]\\s*(.*)$`), timestamp: 1, level: 2, message: 3 },
  { pattern: new RegExp(`^\\[(${TIMESTAMP_SOURCE})\\]\\s+(${LEVEL_SOURCE})\\s*[-:]?\\s*(.*)$`), timestamp: 1, level: 2, message: 3 },
  { pattern: new RegExp(`^(${TIMESTAMP_SOURCE})\\s+\\[?(${LEVEL_SOURCE})\\]?\\s*[-:]?\\s*(.*)$`), timestamp: 1, level: 2, message: 3 },
  { pattern: new RegExp(`^\\[?(${LEVEL_SOURCE})\\]?\\s+\\[?(${TIMESTAMP_SOURCE})\\]?\\s*[-:]?\\s*(.*)$`), timestamp: 2, level: 1, message: 3 },
  { pattern: new RegExp(`^(${TIMESTAMP_SOURCE})\\s+(.*)$`), timestamp: 1, message: 2 },
  { pattern: new RegExp(`^(${SHORT_TIMESTAMP_SOURCE})\\s+\\[?(${LEVEL_SOURCE})\\]?\\s*[-:]?\\s*(.*)$`), timestamp: 1, level: 2, message: 3 },
  { pattern: new RegExp(`^(${SHORT_TIMESTAMP_SOURCE})\\s+(.*)$`), timestamp: 1, message: 2 },
];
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

  static disposeAll() {
    for (const panel of ReaderPanel.panels.values()) {
      panel.dispose();
    }
    ReaderPanel.panels.clear();
  }

  private constructor(
    private readonly extensionUri: vscode.Uri,
    private fileUri: vscode.Uri | undefined,
    private readonly panelId: string,
    panel: vscode.WebviewPanel,
  ) {
    this.panel = panel;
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
    }, null, this.disposables);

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

    await this.scanLog(run, maxRows, readChunkSize, normalizeFilter(rawFilter));
  }

  private async scanLog(run: number, maxRows: number, readChunkSize: number, filter: NormalizedFilter) {
    if (!this.fileUri) {
      return;
    }

    this.panel.webview.postMessage({
      type: 'scanStarted',
      filePath: this.fileUri.fsPath,
      readerMode: 'log',
      maxRows,
    });

    try {
      const stat = await fs.promises.stat(this.fileUri.fsPath);
      const stream = fs.createReadStream(this.fileUri.fsPath, {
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
      let minTime: string | undefined;
      let maxTime: string | undefined;
      let truncated = false;

      for await (const text of rl) {
        if (run !== this.currentRun) {
          rl.close();
          stream.destroy();
          return;
        }

        lineNo += 1;
        scanned += 1;
        const parsed = parseLine(lineNo, text);
        levels.set(parsed.level, (levels.get(parsed.level) ?? 0) + 1);

        if (parsed.timestamp) {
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
          this.panel.webview.postMessage({ type: 'rows', rows: batch.splice(0) });
        }
      }

      if (batch.length) {
        this.panel.webview.postMessage({ type: 'rows', rows: batch });
      }

      this.panel.webview.postMessage({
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
    const tableKind = detectTableKind(filePath);
    if (tableKind === 'xlsx') {
      await this.scanXlsxTable(run, maxRows);
      return;
    }
    if (tableKind === 'xls' || tableKind === 'unknown') {
      this.panel.webview.postMessage({
        type: 'tablePlaceholder',
        filePath,
        tableKind,
      });
      return;
    }

    const delimiter = tableKind === 'tsv' ? '\t' : ',';
    this.panel.webview.postMessage({
      type: 'tableStarted',
      filePath,
      tableKind,
      sheets: [],
      activeSheet: '',
      maxRows,
    });

    try {
      const stat = await fs.promises.stat(filePath);
      const stream = fs.createReadStream(filePath, {
        encoding: 'utf8',
        highWaterMark: readChunkSize,
      });
      const rl = readline.createInterface({
        input: stream,
        crlfDelay: Infinity,
      });

      const batch: Array<{ rowNo: number; cells: string[] }> = [];
      let physicalLineNo = 0;
      let logicalRowNo = 0;
      let displayed = 0;
      let truncated = false;
      let pendingRecord = '';

      for await (const text of rl) {
        if (run !== this.currentRun) {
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
          this.panel.webview.postMessage({ type: 'tableHeader', columns: normalizeTableHeaders(cells) });
          continue;
        }

        if (displayed >= maxRows) {
          truncated = true;
          continue;
        }

        displayed += 1;
        batch.push({ rowNo: logicalRowNo, cells });
        if (batch.length >= 500) {
          this.panel.webview.postMessage({ type: 'tableRows', rows: batch.splice(0) });
        }
      }

      if (pendingRecord) {
        logicalRowNo += 1;
        const cells = parseDelimitedRow(pendingRecord, delimiter);
        if (logicalRowNo === 1) {
          this.panel.webview.postMessage({ type: 'tableHeader', columns: normalizeTableHeaders(cells) });
        } else if (displayed < maxRows) {
          displayed += 1;
          batch.push({ rowNo: logicalRowNo, cells });
        } else {
          truncated = true;
        }
      }

      if (batch.length) {
        this.panel.webview.postMessage({ type: 'tableRows', rows: batch });
      }

      this.panel.webview.postMessage({
        type: 'tableFinished',
        totalRows: logicalRowNo,
        displayed,
        physicalLines: physicalLineNo,
        fileSize: stat.size,
        truncated,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.panel.webview.postMessage({ type: 'scanFailed', message });
      vscode.window.showErrorMessage(`Reader failed to open ${filePath}: ${message}`);
    }
  }

  private async scanXlsxTable(run: number, maxRows: number) {
    if (!this.fileUri) {
      return;
    }

    const filePath = this.fileUri.fsPath;
    this.panel.webview.postMessage({
      type: 'tableStarted',
      filePath,
      tableKind: 'xlsx',
      sheets: [],
      activeSheet: '',
      maxRows,
    });

    try {
      const stat = await fs.promises.stat(filePath);
      const sheets = await readXlsxFile(filePath);
      if (run !== this.currentRun) {
        return;
      }

      const sheetNames = sheets.map((sheet) => sheet.sheet);
      const worksheet = this.tableSheetName
        ? sheets.find((sheet) => sheet.sheet === this.tableSheetName) ?? sheets[0]
        : sheets[0];

      if (!worksheet) {
        this.panel.webview.postMessage({ type: 'tableHeader', columns: [] });
        this.panel.webview.postMessage({
          type: 'tableFinished',
          totalRows: 0,
          displayed: 0,
          physicalLines: 0,
          fileSize: stat.size,
          truncated: false,
        });
        return;
      }

      this.tableSheetName = worksheet.sheet;
      this.panel.webview.postMessage({
        type: 'tableStarted',
        filePath,
        tableKind: 'xlsx',
        sheets: sheetNames,
        activeSheet: worksheet.sheet,
        maxRows,
      });

      const header = tableRowToTextCells(worksheet.data[0] ?? []);
      this.panel.webview.postMessage({ type: 'tableHeader', columns: normalizeTableHeaders(header) });

      const batch: Array<{ rowNo: number; cells: string[] }> = [];
      let displayed = 0;
      let truncated = false;
      for (let index = 1; index < worksheet.data.length; index += 1) {
        if (run !== this.currentRun) {
          return;
        }

        if (displayed >= maxRows) {
          truncated = true;
          continue;
        }

        const cells = tableRowToTextCells(worksheet.data[index]);
        if (!cells.some((cell) => cell !== '')) {
          continue;
        }

        displayed += 1;
        batch.push({ rowNo: index + 1, cells });
        if (batch.length >= 500) {
          this.panel.webview.postMessage({ type: 'tableRows', rows: batch.splice(0) });
        }
      }

      if (batch.length) {
        this.panel.webview.postMessage({ type: 'tableRows', rows: batch });
      }

      this.panel.webview.postMessage({
        type: 'tableFinished',
        totalRows: worksheet.data.length,
        displayed,
        physicalLines: worksheet.data.length,
        fileSize: stat.size,
        truncated,
      });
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
    const nonce = getNonce();
    const style = this.panel.webview.cspSource;
    return /* html */ `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${style} 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reader</title>
  <style>
    :root {
      --row-height: 24px;
      --line-no-width: 76px;
      --log-font-size: var(--vscode-editor-font-size);
    }
    body {
      margin: 0;
      height: 100vh;
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      color: var(--vscode-foreground);
      background: var(--vscode-editor-background);
      font-family: var(--vscode-font-family);
      overflow: hidden;
    }
    .main-area {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      min-height: 0;
    }
    .toolbar {
      position: relative;
      display: grid;
      gap: 8px;
      padding: 10px 12px;
      border-bottom: 1px solid var(--vscode-panel-border);
      background: var(--vscode-sideBar-background);
    }
    .time-row {
      display: grid;
      grid-template-columns: minmax(190px, 1fr) minmax(190px, 1fr) minmax(180px, 1fr) minmax(260px, 1.5fr) auto;
      gap: 8px;
      align-items: end;
      min-width: 0;
    }
    body.mode-table .time-row {
      grid-template-columns: minmax(180px, 0.7fr) minmax(220px, 1fr) minmax(260px, 1.5fr) auto;
    }
    .table-only {
      display: none;
    }
    body.mode-table .table-only {
      display: grid;
    }
    body.mode-table .log-only {
      display: none;
    }
    .field {
      display: grid;
      gap: 3px;
      min-width: 0;
    }
    .field label {
      color: var(--vscode-descriptionForeground);
      font-size: 11px;
    }
    input,
    select {
      min-width: 0;
      height: 28px;
      box-sizing: border-box;
      padding: 3px 7px;
      border: 1px solid var(--vscode-input-border, transparent);
      color: var(--vscode-input-foreground);
      background: var(--vscode-input-background);
      font-family: var(--vscode-font-family);
    }
    button {
      height: 28px;
      padding: 0 10px;
      color: var(--vscode-button-foreground);
      background: var(--vscode-button-background);
      border: 0;
      cursor: pointer;
    }
    .icon-btn {
      width: 28px;
      padding: 0;
      font-size: 16px;
      line-height: 28px;
    }
    button:hover {
      background: var(--vscode-button-hoverBackground);
    }
    .tag-row {
      display: flex;
      gap: 8px;
      align-items: center;
      min-width: 0;
      min-height: 30px;
    }
    .tag-row.is-collapsed {
      min-height: 0;
      height: 0;
      margin-top: -8px;
      overflow: visible;
    }
    .tag-actions {
      display: flex;
      gap: 4px;
      flex: 0 0 auto;
    }
    .tag-actions #apply {
      width: auto;
    }
    .tag-list {
      display: flex;
      flex: 1 1 auto;
      gap: 6px;
      align-items: center;
      min-height: 30px;
      min-width: 0;
      overflow-x: auto;
      scrollbar-width: none;
      scroll-behavior: smooth;
      cursor: grab;
    }
    .tag-list::-webkit-scrollbar {
      display: none;
    }
    .tag-list.is-drag-scrolling {
      cursor: grabbing;
    }
    .filter-action {
      flex: 0 0 auto;
      margin-left: auto;
    }
    .tag-collapse-toggle {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      height: 26px;
      min-width: 26px;
      padding: 0 8px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: 6px;
      color: var(--vscode-descriptionForeground);
      background: color-mix(in srgb, var(--vscode-sideBar-background) 86%, var(--vscode-foreground) 14%);
      font-size: 12px;
    }
    .tag-row.is-collapsed .tag-collapse-toggle {
      position: absolute;
      left: 12px;
      bottom: -13px;
      width: 26px;
      min-width: 26px;
      height: 18px;
      padding: 0;
      z-index: 5;
      font-size: 12px;
      line-height: 18px;
      border-radius: 0 0 5px 5px;
    }
    .tag-collapse-toggle:hover {
      color: var(--vscode-foreground);
      background: color-mix(in srgb, var(--vscode-sideBar-background) 78%, var(--vscode-foreground) 22%);
    }
    .tag-row.is-collapsed .tag-actions,
    .tag-row.is-collapsed .tag-list,
    .tag-row.is-collapsed .filter-action {
      display: none;
    }
    .tag-empty {
      color: var(--vscode-descriptionForeground);
      font-size: 12px;
    }
    .tag-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 24px;
      max-width: 340px;
      box-sizing: border-box;
      padding: 0 4px 0 9px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: 5px;
      color: var(--vscode-foreground);
      background: color-mix(in srgb, var(--vscode-foreground) 7%, transparent);
      white-space: nowrap;
      cursor: default;
      user-select: none;
    }
    .tag-chip.include {
      border-color: color-mix(in srgb, var(--vscode-charts-blue) 48%, transparent);
      background: color-mix(in srgb, var(--vscode-charts-blue) 17%, transparent);
    }
    .tag-chip.exclude {
      border-color: color-mix(in srgb, var(--vscode-editorError-foreground) 42%, transparent);
      background: color-mix(in srgb, var(--vscode-editorError-foreground) 14%, transparent);
    }
    .tag-mode {
      color: var(--vscode-descriptionForeground);
      font-size: 11px;
    }
    .tag-text {
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .tag-remove {
      width: 18px;
      height: 18px;
      padding: 0;
      border-radius: 3px;
      color: var(--vscode-descriptionForeground);
      background: transparent;
      line-height: 18px;
    }
    .tag-remove:hover {
      color: var(--vscode-foreground);
      background: color-mix(in srgb, var(--vscode-foreground) 12%, transparent);
    }
    .meta {
      display: grid;
      gap: 2px;
      min-width: 0;
      color: var(--vscode-descriptionForeground);
      font-size: 12px;
      line-height: 1.35;
    }
    .summary,
    .file-path {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .summary strong {
      color: var(--vscode-foreground);
      font-weight: 500;
    }
    .file-button {
      height: auto;
      min-height: 18px;
      max-width: 100%;
      padding: 0;
      color: var(--vscode-textLink-foreground);
      background: transparent;
      text-align: left;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .file-button:hover {
      color: var(--vscode-textLink-activeForeground);
      background: transparent;
      text-decoration: underline;
    }
    .search-control {
      display: grid;
      grid-template-columns: minmax(120px, 1fr) 28px 28px;
      gap: 4px;
      min-width: 0;
    }
    #viewport {
      position: relative;
      height: 100%;
      min-height: 0;
      overflow: auto;
      font-family: var(--vscode-editor-font-family), monospace;
      font-size: var(--log-font-size);
      line-height: var(--row-height);
    }
    .pin-panel {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      width: 172px;
      min-height: 0;
      border-left: 1px solid var(--vscode-panel-border);
      background: var(--vscode-sideBar-background);
    }
    .pin-panel[hidden] {
      display: none;
    }
    .pin-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      height: 32px;
      padding: 0 8px;
      border-bottom: 1px solid var(--vscode-panel-border);
      color: var(--vscode-descriptionForeground);
      font-size: 12px;
    }
    .pin-clear {
      width: 22px;
      height: 22px;
      padding: 0;
      color: var(--vscode-descriptionForeground);
      background: transparent;
      border-radius: 4px;
      line-height: 22px;
    }
    .pin-clear:hover {
      color: var(--vscode-foreground);
      background: color-mix(in srgb, var(--vscode-foreground) 12%, transparent);
    }
    .pin-list {
      min-height: 0;
      overflow: auto;
      padding: 6px;
    }
    .pin-item {
      display: grid;
      gap: 3px;
      width: 100%;
      height: auto;
      min-height: 42px;
      padding: 6px;
      border: 1px solid transparent;
      border-radius: 5px;
      color: var(--vscode-foreground);
      background: transparent;
      text-align: left;
    }
    .pin-item:hover {
      border-color: var(--vscode-focusBorder);
      background: color-mix(in srgb, var(--vscode-list-hoverBackground) 76%, transparent);
    }
    .pin-line-no {
      color: var(--vscode-textLink-foreground);
      font-family: var(--vscode-editor-font-family), monospace;
      font-size: 12px;
    }
    .pin-preview {
      overflow: hidden;
      color: var(--vscode-descriptionForeground);
      font-size: 11px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    #spacer {
      position: relative;
      width: 1px;
      opacity: 0;
    }
    #rows {
      position: absolute;
      left: 0;
      right: 0;
      top: 0;
    }
    #viewport.wrap-lines #spacer {
      display: none;
    }
    #viewport.wrap-lines #rows {
      position: static;
      transform: none !important;
    }
    .row {
      display: grid;
      grid-template-columns: var(--line-no-width) 184px 76px 1fr;
      min-width: max-content;
      height: var(--row-height);
      white-space: pre;
    }
    #viewport.wrap-lines .row {
      min-width: 0;
      height: auto;
      min-height: var(--row-height);
      white-space: normal;
      align-items: start;
    }
    #viewport.wrap-lines .line-text {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    #viewport.wrap-lines .time-cell,
    #viewport.wrap-lines .level-cell {
      white-space: pre-wrap;
    }
    .line-no {
      box-sizing: border-box;
      padding: 0 10px 0 8px;
      color: var(--vscode-editorLineNumber-foreground);
      text-align: right;
      user-select: none;
    }
    .time-cell,
    .level-cell,
    .line-text {
      box-sizing: border-box;
      padding-right: 16px;
    }
    .line-text[contenteditable="true"] {
      min-width: 360px;
      outline: 1px solid transparent;
      cursor: text;
    }
    .line-text[contenteditable="true"]:focus {
      outline-color: var(--vscode-focusBorder);
      background: color-mix(in srgb, var(--vscode-input-background) 62%, transparent);
    }
    .time-cell {
      color: var(--vscode-descriptionForeground);
    }
    .level-cell {
      color: var(--vscode-descriptionForeground);
      font-weight: 600;
    }
    .level-cell:empty::before,
    .time-cell:empty::before {
      content: " ";
    }
    .level-DEBUG .line-text,
    .level-TRACE .line-text { color: var(--vscode-descriptionForeground); }
    .search-hit {
      color: var(--vscode-editor-findMatchForeground, inherit);
      background: var(--vscode-editor-findMatchHighlightBackground);
      border-radius: 2px;
    }
    .current-search-hit {
      color: var(--vscode-editor-findMatchForeground, inherit);
      background: var(--vscode-editor-findMatchBackground);
      outline: 1px solid var(--vscode-editor-findMatchBorder, transparent);
      border-radius: 2px;
    }
    .context-menu {
      position: fixed;
      z-index: 30;
      min-width: 112px;
      padding: 4px;
      border: 1px solid var(--vscode-menu-border, var(--vscode-panel-border));
      border-radius: 5px;
      background: var(--vscode-menu-background, var(--vscode-sideBar-background));
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.24);
    }
    .context-menu[hidden] {
      display: none;
    }
    .context-menu button {
      display: block;
      width: 100%;
      height: 26px;
      padding: 0 8px;
      color: var(--vscode-menu-foreground, var(--vscode-foreground));
      background: transparent;
      text-align: left;
    }
    .context-menu button:hover {
      background: var(--vscode-menu-selectionBackground, var(--vscode-list-hoverBackground));
    }
    .context-menu button:disabled {
      color: var(--vscode-disabledForeground);
      background: transparent;
      cursor: not-allowed;
    }
    .tone-text.level-INFO .level-cell { color: var(--vscode-charts-blue); }
    .tone-text.level-WARNING .level-cell,
    .tone-text.level-WARN .level-cell { color: var(--vscode-editorWarning-foreground); }
    .tone-text.level-ERROR .level-cell,
    .tone-text.level-FATAL .level-cell { color: var(--vscode-editorError-foreground); }
    .tone-row.level-INFO {
      color: color-mix(in srgb, var(--vscode-charts-blue) 68%, var(--vscode-foreground));
      background: color-mix(in srgb, var(--vscode-charts-blue) 12%, transparent);
    }
    .tone-row.level-WARNING,
    .tone-row.level-WARN {
      color: color-mix(in srgb, var(--vscode-editorWarning-foreground) 70%, var(--vscode-foreground));
      background: color-mix(in srgb, var(--vscode-editorWarning-foreground) 13%, transparent);
    }
    .tone-row.level-ERROR,
    .tone-row.level-FATAL {
      color: color-mix(in srgb, var(--vscode-editorError-foreground) 72%, var(--vscode-foreground));
      background: color-mix(in srgb, var(--vscode-editorError-foreground) 15%, transparent);
    }
    .row.is-pinned {
      background: color-mix(in srgb, var(--vscode-editorWarning-foreground) 19%, transparent);
      box-shadow: inset 3px 0 0 var(--vscode-editorWarning-foreground);
    }
    .table-row {
      display: grid;
      grid-template-columns: var(--table-columns);
      min-width: max-content;
      height: var(--row-height);
      white-space: pre;
      line-height: var(--row-height);
      border-bottom: 1px solid color-mix(in srgb, var(--vscode-panel-border) 58%, transparent);
    }
    .table-row.is-header {
      color: var(--vscode-foreground);
      background: var(--vscode-sideBar-background);
      font-weight: 600;
    }
    .table-row.is-active-search {
      background: color-mix(in srgb, var(--vscode-editor-findMatchBackground) 32%, transparent);
    }
    .table-cell {
      box-sizing: border-box;
      min-width: 0;
      height: var(--row-height);
      padding: 0 12px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      border-right: 1px solid color-mix(in srgb, var(--vscode-panel-border) 58%, transparent);
    }
    .table-row-no {
      color: var(--vscode-editorLineNumber-foreground);
      text-align: right;
      user-select: none;
    }
    .empty {
      padding: 28px 12px;
      color: var(--vscode-descriptionForeground);
    }
    .dialog-backdrop {
      position: fixed;
      inset: 0;
      display: grid;
      place-items: center;
      background: color-mix(in srgb, var(--vscode-editor-background) 58%, transparent);
      z-index: 20;
    }
    .dialog-backdrop[hidden] {
      display: none;
    }
    .dialog {
      width: min(420px, calc(100vw - 36px));
      padding: 14px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: 6px;
      background: var(--vscode-sideBar-background);
      box-shadow: 0 14px 32px rgba(0, 0, 0, 0.28);
    }
    .settings-dialog {
      width: min(560px, calc(100vw - 36px));
    }
    .dialog-title {
      margin-bottom: 10px;
      font-weight: 600;
    }
    .dialog-copy {
      margin-bottom: 12px;
      color: var(--vscode-descriptionForeground);
      font-size: 12px;
      line-height: 1.5;
    }
    .settings-grid {
      display: grid;
      gap: 10px;
    }
    .setting-row {
      display: grid;
      grid-template-columns: 90px 1fr;
      gap: 10px;
      align-items: center;
    }
    .setting-level {
      font-family: var(--vscode-editor-font-family), monospace;
      font-size: 12px;
    }
    .segment {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 4px;
    }
    .segment.two {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .segment button {
      color: var(--vscode-foreground);
      background: color-mix(in srgb, var(--vscode-foreground) 7%, transparent);
      border: 1px solid var(--vscode-panel-border);
      border-radius: 5px;
      font-size: 12px;
    }
    .segment button.is-active {
      color: var(--vscode-button-foreground);
      background: var(--vscode-button-background);
      border-color: color-mix(in srgb, var(--vscode-button-background) 70%, var(--vscode-panel-border));
    }
    .dialog-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 12px;
    }
    .dialog-actions .secondary {
      color: var(--vscode-button-secondaryForeground);
      background: var(--vscode-button-secondaryBackground);
    }
    .dialog-actions .secondary:hover {
      background: var(--vscode-button-secondaryHoverBackground);
    }
    .font-size-control {
      display: grid;
      grid-template-columns: 1fr 64px;
      gap: 8px;
      align-items: center;
    }
    @media (max-width: 900px) {
      .time-row {
        grid-template-columns: 1fr 1fr;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="time-row">
      <div class="field log-only">
        <label for="startTime">开始时间</label>
        <input id="startTime" type="text" placeholder="10 或 2026-04-24 10:00:00.000">
      </div>
      <div class="field log-only">
        <label for="endTime">结束时间</label>
        <input id="endTime" type="text" placeholder="34 表示直到最后">
      </div>
      <div class="field table-only">
        <label for="sheetSelect">工作表</label>
        <select id="sheetSelect"></select>
      </div>
      <div class="field">
        <label for="contentSearch">内容搜索</label>
        <div class="search-control">
          <input id="contentSearch" type="search" placeholder="高亮并跳转">
          <button id="searchPrev" class="icon-btn" title="上一个搜索结果">‹</button>
          <button id="searchNext" class="icon-btn" title="下一个搜索结果">›</button>
        </div>
      </div>
      <div class="meta">
        <button id="openFileButton" class="file-button" title="打开日志文件">打开日志文件</button>
        <div id="summary" class="summary">准备读取日志</div>
      </div>
      <button id="settingsButton" class="icon-btn" title="Reader 设置">⚙</button>
    </div>
    <div id="tagRow" class="tag-row log-only">
      <button id="toggleTags" class="tag-collapse-toggle" title="展开或收起标签工具栏">‹ 标签</button>
      <div class="tag-actions">
        <button id="addInclude" class="icon-btn" title="添加包含标签">+</button>
        <button id="addExclude" class="icon-btn" title="添加排除标签">-</button>
      </div>
      <div id="tagList" class="tag-list"></div>
      <button id="apply" class="filter-action">过滤</button>
    </div>
  </div>
  <div class="main-area">
    <div id="viewport">
      <div id="spacer"></div>
      <div id="rows"></div>
    </div>
    <aside id="pinPanel" class="pin-panel" hidden>
      <div class="pin-header">
        <span>钉住行</span>
        <button id="clearPins" class="pin-clear" title="清空钉住行">x</button>
      </div>
      <div id="pinList" class="pin-list"></div>
    </aside>
  </div>
  <div id="rowContextMenu" class="context-menu" hidden>
    <button id="copyRowAction">复制</button>
    <button id="pasteRowAction">粘贴</button>
    <button id="pinRowAction">钉住</button>
  </div>
  <div id="tagDialogBackdrop" class="dialog-backdrop" hidden>
    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="tagDialogTitle">
      <div id="tagDialogTitle" class="dialog-title">添加标签</div>
      <input id="tagDialogInput" type="text">
      <div class="dialog-actions">
        <button id="tagDialogCancel" class="secondary">取消</button>
        <button id="tagDialogSave">保存</button>
      </div>
    </div>
  </div>
  <div id="settingsBackdrop" class="dialog-backdrop" hidden>
    <div class="dialog settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settingsTitle">
      <div id="settingsTitle" class="dialog-title">Reader 设置</div>
      <div class="dialog-copy">颜色提醒可以分别设置每个级别的强调方式。</div>
      <div id="colorSettings" class="settings-grid"></div>
      <div class="dialog-actions">
        <button id="settingsClose">完成</button>
      </div>
    </div>
  </div>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    let rowHeight = 24;
    let readerMode = 'log';
    const rows = [];
    const tableRows = [];
    const tableColumns = [];
    const tableColumnWidths = [];
    let tableColumnCount = 0;
    const viewport = document.getElementById('viewport');
    const spacer = document.getElementById('spacer');
    const rowsEl = document.getElementById('rows');
    const pinPanel = document.getElementById('pinPanel');
    const pinList = document.getElementById('pinList');
    const clearPins = document.getElementById('clearPins');
    const rowContextMenu = document.getElementById('rowContextMenu');
    const copyRowAction = document.getElementById('copyRowAction');
    const pasteRowAction = document.getElementById('pasteRowAction');
    const pinRowAction = document.getElementById('pinRowAction');
    const summary = document.getElementById('summary');
    const openFileButton = document.getElementById('openFileButton');
    const startTime = document.getElementById('startTime');
    const endTime = document.getElementById('endTime');
    const sheetSelect = document.getElementById('sheetSelect');
    const contentSearch = document.getElementById('contentSearch');
    const searchPrev = document.getElementById('searchPrev');
    const searchNext = document.getElementById('searchNext');
    const apply = document.getElementById('apply');
    const settingsButton = document.getElementById('settingsButton');
    const addInclude = document.getElementById('addInclude');
    const addExclude = document.getElementById('addExclude');
    const tagRow = document.getElementById('tagRow');
    const toggleTags = document.getElementById('toggleTags');
    const tagList = document.getElementById('tagList');
    const tagDialogBackdrop = document.getElementById('tagDialogBackdrop');
    const tagDialogTitle = document.getElementById('tagDialogTitle');
    const tagDialogInput = document.getElementById('tagDialogInput');
    const tagDialogCancel = document.getElementById('tagDialogCancel');
    const tagDialogSave = document.getElementById('tagDialogSave');
    const settingsBackdrop = document.getElementById('settingsBackdrop');
    const colorSettings = document.getElementById('colorSettings');
    const settingsClose = document.getElementById('settingsClose');

    let renderRequest = 0;
    let scanning = false;
    let lastMaxRows = 0;
    let timeValuesHydrated = false;
    let nextTagId = 1;
    let editingTagId = null;
    let editingMode = 'include';
    let searchNeedle = '';
    let searchMatches = [];
    let activeSearchMatch = -1;
    let activeFilePath = '';
    let pendingRestoreLineNo = null;
    let contextMenuRowIndex = -1;
    let pendingPasteRowIndex = -1;
    let emptyMessage = '没有匹配的日志行';
    let syncingSheetSelect = false;
    const persistedState = vscode.getState() || {};
    const colorModes = {
      INFO: persistedState.colorModes?.INFO || 'text',
      WARNING: persistedState.colorModes?.WARNING || 'text',
      ERROR: persistedState.colorModes?.ERROR || 'text',
    };
    let toolMode = persistedState.toolMode || 'read';
    let logFontSize = clampNumber(persistedState.logFontSize, 10, 28, 13);
    let tagsCollapsed = persistedState.tagsCollapsed === true;
    let wrapLines = persistedState.wrapLines === true;
    let pinFilePath = persistedState.pinFilePath || '';
    let pinnedRows = Array.isArray(persistedState.pinnedRows) ? persistedState.pinnedRows : [];
    const tags = [];

    function setReaderMode(mode) {
      readerMode = mode === 'table' ? 'table' : 'log';
      document.body.classList.toggle('mode-table', readerMode === 'table');
      document.body.classList.toggle('mode-log', readerMode === 'log');
      closeRowContextMenu();
    }

    function clearLogRows() {
      rows.length = 0;
      searchMatches = [];
      activeSearchMatch = -1;
    }

    function clearTableRows() {
      tableRows.length = 0;
      tableColumns.length = 0;
      tableColumnWidths.length = 0;
      tableColumnCount = 0;
      searchMatches = [];
      activeSearchMatch = -1;
    }

    function renderSheetOptions(sheets, activeSheet) {
      syncingSheetSelect = true;
      if (!sheets || !sheets.length) {
        sheetSelect.innerHTML = '<option value="">单表</option>';
        sheetSelect.value = '';
        sheetSelect.disabled = true;
      } else {
        sheetSelect.innerHTML = sheets.map((sheet) => '<option value="' + escapeHtml(sheet) + '">' + escapeHtml(sheet) + '</option>').join('');
        sheetSelect.value = activeSheet || sheets[0] || '';
        sheetSelect.disabled = sheets.length <= 1;
      }
      syncingSheetSelect = false;
    }

    function requestFilter() {
      pendingRestoreLineNo = currentTopLineNo();
      clearLogRows();
      render();
      vscode.postMessage({
        type: 'filter',
        filter: {
          includeTags: tags.filter((tag) => tag.mode === 'include').map((tag) => tag.value),
          excludeTags: tags.filter((tag) => tag.mode === 'exclude').map((tag) => tag.value),
          caseSensitive: false,
          startTime: startTime.value,
          endTime: endTime.value,
        },
      });
    }

    function currentTopLineNo() {
      if (!rows.length) return null;
      if (!wrapLines) {
        const index = Math.max(0, Math.min(rows.length - 1, Math.floor(viewport.scrollTop / rowHeight)));
        return rows[index]?.lineNo ?? null;
      }

      const firstRow = rowsEl.querySelector('.row');
      if (!firstRow) return rows[0]?.lineNo ?? null;
      const viewportTop = viewport.getBoundingClientRect().top;
      let candidate = firstRow;
      for (const rowEl of rowsEl.querySelectorAll('.row')) {
        if (rowEl.getBoundingClientRect().bottom >= viewportTop) {
          candidate = rowEl;
          break;
        }
      }
      const index = Number(candidate.getAttribute('data-row-index'));
      return rows[index]?.lineNo ?? rows[0]?.lineNo ?? null;
    }

    function renderTags() {
      if (!tags.length) {
        tagList.innerHTML = '<div class="tag-empty">添加包含或排除标签后，日志会按标签自动过滤</div>';
        return;
      }

      tagList.innerHTML = tags.map((tag) => {
        const modeText = tag.mode === 'include' ? '包含' : '排除';
        return '<div class="tag-chip ' + tag.mode + '" data-id="' + tag.id + '" title="双击编辑">' +
          '<span class="tag-mode">' + modeText + '</span>' +
          '<span class="tag-text">' + escapeHtml(tag.value) + '</span>' +
          '<button class="tag-remove" data-id="' + tag.id + '" title="删除">x</button>' +
          '</div>';
      }).join('');
    }

    function renderPins() {
      pinPanel.hidden = pinnedRows.length === 0;
      if (!pinnedRows.length) {
        pinList.innerHTML = '';
        return;
      }

      pinList.innerHTML = pinnedRows.map((pin) => {
        return '<button class="pin-item" data-line-no="' + pin.lineNo + '" title="' + escapeHtml(pin.preview) + '">' +
          '<span class="pin-line-no">#' + pin.lineNo + '</span>' +
          '<span class="pin-preview">' + escapeHtml(pin.preview) + '</span>' +
          '</button>';
      }).join('');
    }

    function clearPinnedRows() {
      pinnedRows = [];
      persistState();
      renderPins();
      render();
    }

    function togglePin(rowIndex) {
      const row = rows[rowIndex];
      if (!row) return;

      const existingIndex = pinnedRows.findIndex((pin) => pin.lineNo === row.lineNo);
      if (existingIndex >= 0) {
        pinnedRows.splice(existingIndex, 1);
      } else {
        pinnedRows.push({
          lineNo: row.lineNo,
          preview: pinPreview(row),
        });
        pinnedRows.sort((left, right) => left.lineNo - right.lineNo);
      }

      pinFilePath = activeFilePath;
      persistState();
      renderPins();
      render();
    }

    function pinPreview(row) {
      const pieces = [];
      if (row.timestamp) pieces.push(row.timestamp);
      if (row.level && row.level !== 'UNKNOWN') pieces.push(row.level);
      pieces.push(row.message || row.text || '');
      return pieces.join(' ').slice(0, 220);
    }

    function isPinned(lineNo) {
      return pinnedRows.some((pin) => pin.lineNo === lineNo);
    }

    function openRowContextMenu(event, rowIndex) {
      const row = rows[rowIndex];
      if (!row) return;

      event.preventDefault();
      contextMenuRowIndex = rowIndex;
      pinRowAction.textContent = isPinned(row.lineNo) ? '取消钉住' : '钉住';
      pasteRowAction.disabled = toolMode !== 'edit';
      pasteRowAction.title = toolMode === 'edit' ? '粘贴到当前日志内容' : '切换到编辑模式后可粘贴';
      rowContextMenu.hidden = false;
      rowContextMenu.style.left = event.clientX + 'px';
      rowContextMenu.style.top = event.clientY + 'px';

      const rect = rowContextMenu.getBoundingClientRect();
      const left = Math.min(event.clientX, window.innerWidth - rect.width - 8);
      const top = Math.min(event.clientY, window.innerHeight - rect.height - 8);
      rowContextMenu.style.left = Math.max(8, left) + 'px';
      rowContextMenu.style.top = Math.max(8, top) + 'px';
    }

    function closeRowContextMenu() {
      rowContextMenu.hidden = true;
      contextMenuRowIndex = -1;
    }

    function selectedText() {
      const selection = window.getSelection();
      return selection ? selection.toString() : '';
    }

    function copyFromContextRow() {
      const row = rows[contextMenuRowIndex];
      if (!row) return;

      const text = selectedText() || row.text || row.message || '';
      vscode.postMessage({ type: 'copyText', text });
    }

    function requestPasteIntoContextRow() {
      if (toolMode !== 'edit') return;
      pendingPasteRowIndex = contextMenuRowIndex;
      vscode.postMessage({ type: 'requestPaste' });
    }

    function pasteIntoContextRow(text) {
      const targetRowIndex = pendingPasteRowIndex;
      pendingPasteRowIndex = -1;
      if (toolMode !== 'edit' || targetRowIndex < 0) return;

      render();
      requestAnimationFrame(() => {
        const cell = rowsEl.querySelector('.line-text[data-row-index="' + targetRowIndex + '"]');
        if (!cell) return;

        cell.focus();
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(cell);
        range.collapse(false);
        selection.removeAllRanges();
        selection.addRange(range);
        document.execCommand('insertText', false, text);
      });
    }

    function jumpToLineNo(lineNo) {
      const index = rows.findIndex((row) => row.lineNo === lineNo);
      if (index < 0) {
        setSummary('第 <strong>' + lineNo + '</strong> 行不在当前过滤结果中');
        return;
      }

      if (wrapLines) {
        viewport.scrollTop = 0;
        render();
        requestAnimationFrame(() => {
          rowsEl.querySelector('.row[data-row-index="' + index + '"]')?.scrollIntoView({ block: 'center' });
        });
        return;
      }

      viewport.scrollTop = Math.max(0, index * rowHeight - Math.floor(viewport.clientHeight / 3));
      render();
    }

    function addTag(mode) {
      openTagDialog(mode);
    }

    function editTag(id) {
      const tag = tags.find((item) => item.id === id);
      if (!tag) return;

      openTagDialog(tag.mode, tag.id, tag.value);
    }

    function removeTag(id) {
      const index = tags.findIndex((tag) => tag.id === id);
      if (index < 0) return;

      tags.splice(index, 1);
      renderTags();
      requestFilter();
    }

    function openTagDialog(mode, id = null, value = '') {
      editingTagId = id;
      editingMode = mode;
      tagDialogTitle.textContent = (id === null ? '添加' : '编辑') + (mode === 'include' ? '包含标签' : '排除标签');
      tagDialogInput.value = value;
      tagDialogBackdrop.hidden = false;
      tagDialogInput.focus();
      tagDialogInput.select();
    }

    function closeTagDialog() {
      tagDialogBackdrop.hidden = true;
      editingTagId = null;
    }

    function saveTagDialog() {
      const trimmed = tagDialogInput.value.trim();
      if (!trimmed) {
        closeTagDialog();
        return;
      }

      if (editingTagId === null) {
        tags.push({ id: nextTagId++, mode: editingMode, value: trimmed });
      } else {
        const tag = tags.find((item) => item.id === editingTagId);
        if (tag) {
          tag.value = trimmed;
        }
      }

      closeTagDialog();
      renderTags();
      requestFilter();
    }

    function renderSettings() {
      const levels = [
        ['INFO', 'INFO'],
        ['WARNING', 'WARNING / WARN'],
        ['ERROR', 'ERROR / FATAL'],
      ];
      const modeSettings = '<div class="setting-row">' +
        '<div class="setting-level">模式</div>' +
        '<div class="segment two" data-setting="toolMode">' +
        renderToolModeButton('read', '阅读') +
        renderToolModeButton('edit', '编辑') +
        '</div>' +
        '</div>';
      const fontSettings = '<div class="setting-row">' +
        '<div class="setting-level">字号</div>' +
        '<div class="font-size-control">' +
        '<input id="fontSizeRange" type="range" min="10" max="28" step="1" value="' + logFontSize + '">' +
        '<input id="fontSizeNumber" type="number" min="10" max="28" step="1" value="' + logFontSize + '">' +
        '</div>' +
        '</div>';
      const wrapSettings = '<div class="setting-row">' +
        '<div class="setting-level">换行</div>' +
        '<div class="segment two" data-setting="wrapLines">' +
        renderWrapModeButton(false, '横向滚动') +
        renderWrapModeButton(true, '自动换行') +
        '</div>' +
        '</div>';
      const colorSettingsHtml = levels.map(([level, label]) => {
        return '<div class="setting-row">' +
          '<div class="setting-level">' + label + '</div>' +
          '<div class="segment" data-level="' + level + '">' +
          renderModeButton(level, 'none', '不强调') +
          renderModeButton(level, 'text', '只改级别') +
          renderModeButton(level, 'row', '整行变色') +
          '</div>' +
          '</div>';
      }).join('');
      colorSettings.innerHTML = modeSettings + fontSettings + wrapSettings + colorSettingsHtml;
    }

    function renderModeButton(level, mode, label) {
      const active = colorModes[level] === mode ? ' is-active' : '';
      return '<button class="' + active + '" data-level="' + level + '" data-mode="' + mode + '">' + label + '</button>';
    }

    function renderToolModeButton(mode, label) {
      const active = toolMode === mode ? ' is-active' : '';
      return '<button class="' + active + '" data-tool-mode="' + mode + '">' + label + '</button>';
    }

    function renderWrapModeButton(enabled, label) {
      const active = wrapLines === enabled ? ' is-active' : '';
      return '<button class="' + active + '" data-wrap-lines="' + String(enabled) + '">' + label + '</button>';
    }

    function openSettings() {
      renderSettings();
      settingsBackdrop.hidden = false;
    }

    function closeSettings() {
      settingsBackdrop.hidden = true;
    }

    function setColorMode(level, mode) {
      colorModes[level] = mode;
      persistState();
      renderSettings();
      render();
    }

    function setToolMode(mode) {
      toolMode = mode === 'edit' ? 'edit' : 'read';
      persistState();
      renderSettings();
      render();
    }

    function setWrapLines(enabled) {
      wrapLines = enabled;
      viewport.classList.toggle('wrap-lines', wrapLines);
      persistState();
      renderSettings();
      render();
    }

    function setLogFontSize(value) {
      logFontSize = clampNumber(value, 10, 28, logFontSize);
      applyLogFontSize();
      persistState();
      syncFontSizeInputs();
      render();
    }

    function applyLogFontSize() {
      rowHeight = Math.max(18, logFontSize + 10);
      document.documentElement.style.setProperty('--log-font-size', logFontSize + 'px');
      document.documentElement.style.setProperty('--row-height', rowHeight + 'px');
    }

    function setTagsCollapsed(collapsed) {
      tagsCollapsed = collapsed;
      tagRow.classList.toggle('is-collapsed', tagsCollapsed);
      toggleTags.textContent = tagsCollapsed ? '⌄' : '⌃ 标签';
      toggleTags.title = tagsCollapsed ? '展开标签工具栏' : '收起标签工具栏';
      persistState();
    }

    function clampNumber(value, min, max, fallback) {
      const numeric = Number(value);
      if (!Number.isFinite(numeric)) return fallback;
      return Math.min(max, Math.max(min, numeric));
    }

    function syncFontSizeInputs() {
      const range = document.getElementById('fontSizeRange');
      const number = document.getElementById('fontSizeNumber');
      if (range) range.value = String(logFontSize);
      if (number) number.value = String(logFontSize);
    }

    function persistState() {
      vscode.setState({ ...(vscode.getState() || {}), colorModes, toolMode, logFontSize, tagsCollapsed, wrapLines, pinFilePath, pinnedRows });
    }

    function colorModeForLevel(level) {
      if (level === 'WARN') return colorModes.WARNING;
      if (level === 'FATAL') return colorModes.ERROR;
      return colorModes[level] || 'none';
    }

    function enableHorizontalTagScroll(element) {
      const dragThreshold = 10;
      let pointerActive = false;
      let dragStarted = false;
      let startX = 0;
      let startScrollLeft = 0;
      let pointerId = null;
      let suppressClickUntil = 0;
      let originalScrollBehavior = '';

      element.addEventListener('wheel', (event) => {
        const canScroll = element.scrollWidth > element.clientWidth + 2;
        if (!canScroll) return;

        const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
        if (!delta) return;

        element.scrollLeft += delta;
        event.preventDefault();
      }, { passive: false });

      element.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || !isValidTagDragTarget(event.target)) return;

        pointerActive = true;
        dragStarted = false;
        pointerId = event.pointerId;
        startX = event.clientX;
        startScrollLeft = element.scrollLeft;
      });

      element.addEventListener('pointermove', (event) => {
        if (!pointerActive) return;

        const deltaX = event.clientX - startX;
        if (!dragStarted) {
          if (Math.abs(deltaX) < dragThreshold) return;

          dragStarted = true;
          originalScrollBehavior = element.style.scrollBehavior;
          element.style.scrollBehavior = 'auto';
          element.classList.add('is-drag-scrolling');
          try {
            element.setPointerCapture(event.pointerId);
          } catch (_error) {
          }
        }

        element.scrollLeft = startScrollLeft - deltaX;
        event.preventDefault();
      });

      const stopDragging = (event) => {
        if (!pointerActive) return;

        if (dragStarted) {
          suppressClickUntil = Date.now() + 180;
        }

        pointerActive = false;
        dragStarted = false;
        element.classList.remove('is-drag-scrolling');
        element.style.scrollBehavior = originalScrollBehavior;
        try {
          element.releasePointerCapture(pointerId ?? event.pointerId);
        } catch (_error) {
        }
        pointerId = null;
      };

      element.addEventListener('pointerup', stopDragging);
      element.addEventListener('pointercancel', stopDragging);
      element.addEventListener('click', (event) => {
        if (Date.now() > suppressClickUntil) return;

        event.preventDefault();
        event.stopPropagation();
        if (typeof event.stopImmediatePropagation === 'function') {
          event.stopImmediatePropagation();
        }
      }, true);
    }

    function isValidTagDragTarget(target) {
      if (!(target instanceof Element)) return false;
      return Boolean(target.closest('.tag-chip')) || !target.closest('button');
    }

    function updateContentSearch({ jump = true } = {}) {
      searchNeedle = contentSearch.value.trim();
      rebuildSearchMatches();
      activeSearchMatch = searchMatches.length ? 0 : -1;

      if (jump && activeSearchMatch >= 0) {
        jumpToActiveSearch();
      } else {
        render();
      }
    }

    function rebuildSearchMatches() {
      searchMatches = [];
      if (!searchNeedle) return;

      const lowerNeedle = searchNeedle.toLowerCase();
      if (readerMode === 'table') {
        tableRows.forEach((row, index) => {
          row.cells.forEach((cell, columnIndex) => {
            collectSearchMatches(index, 'cell:' + columnIndex, cell, lowerNeedle);
          });
        });
        return;
      }

      rows.forEach((row, index) => {
        collectSearchMatches(index, 'timestamp', row.timestamp || '', lowerNeedle);
        collectSearchMatches(index, 'level', row.level === 'UNKNOWN' ? '' : row.level, lowerNeedle);
        collectSearchMatches(index, 'message', row.message, lowerNeedle);
      });
    }

    function collectSearchMatches(rowIndex, field, value, lowerNeedle) {
      const text = String(value);
      const lowerText = text.toLowerCase();
      let start = lowerText.indexOf(lowerNeedle);
      while (start >= 0) {
        searchMatches.push({ rowIndex, field, start, end: start + searchNeedle.length });
        start = lowerText.indexOf(lowerNeedle, start + searchNeedle.length);
      }
    }

    function jumpSearch(direction) {
      if (!searchNeedle) {
        updateContentSearch();
        return;
      }
      if (!searchMatches.length) {
        rebuildSearchMatches();
      }
      if (!searchMatches.length) {
        activeSearchMatch = -1;
        render();
        return;
      }

      activeSearchMatch = activeSearchMatch < 0
        ? direction > 0 ? 0 : searchMatches.length - 1
        : (activeSearchMatch + direction + searchMatches.length) % searchMatches.length;
      jumpToActiveSearch();
    }

    function jumpToActiveSearch() {
      const match = searchMatches[activeSearchMatch];
      if (!match) {
        render();
        return;
      }

      const visualIndex = readerMode === 'table' && tableColumnCount ? match.rowIndex + 1 : match.rowIndex;
      viewport.scrollTop = Math.max(0, visualIndex * rowHeight - Math.floor(viewport.clientHeight / 3));
      render();
    }

    function activeSearchRowIndex() {
      return activeSearchMatch >= 0 ? searchMatches[activeSearchMatch]?.rowIndex ?? -1 : -1;
    }

    function restorePendingScroll() {
      if (pendingRestoreLineNo === null || !rows.length) return false;

      const targetLineNo = pendingRestoreLineNo;
      pendingRestoreLineNo = null;
      let index = rows.findIndex((row) => row.lineNo >= targetLineNo);
      if (index < 0) {
        index = rows.length - 1;
      }

      viewport.scrollTop = wrapLines ? 0 : Math.max(0, index * rowHeight);
      render();
      if (wrapLines) {
        requestAnimationFrame(() => {
          rowsEl.querySelector('.row[data-row-index="' + index + '"]')?.scrollIntoView({ block: 'start' });
        });
      }
      return true;
    }

    function isActiveSearchRange(rowIndex, field, start, end) {
      const match = searchMatches[activeSearchMatch];
      return Boolean(match && match.rowIndex === rowIndex && match.field === field && match.start === start && match.end === end);
    }

    function render() {
      if (renderRequest) {
        cancelAnimationFrame(renderRequest);
      }
      renderRequest = requestAnimationFrame(() => {
        if (readerMode === 'table') {
          renderTable();
          return;
        }

        if (wrapLines) {
          spacer.style.height = '0px';
          rowsEl.style.transform = 'none';
          if (!scanning && rows.length === 0) {
            rowsEl.innerHTML = '<div class="empty">' + escapeHtml(emptyMessage) + '</div>';
            return;
          }
          rowsEl.innerHTML = renderRows(0, rows.length);
          return;
        }

        spacer.style.height = (rows.length * rowHeight) + 'px';
        const scrollTop = viewport.scrollTop;
        const height = viewport.clientHeight;
        const start = Math.max(0, Math.floor(scrollTop / rowHeight) - 10);
        const end = Math.min(rows.length, Math.ceil((scrollTop + height) / rowHeight) + 10);
        rowsEl.style.transform = 'translateY(' + (start * rowHeight) + 'px)';

        if (!scanning && rows.length === 0) {
          rowsEl.innerHTML = '<div class="empty">' + escapeHtml(emptyMessage) + '</div>';
          return;
        }

        rowsEl.innerHTML = renderRows(start, end);
      });
    }

    function renderTable() {
      const total = tableRows.length + (tableColumnCount ? 1 : 0);
      spacer.style.height = (total * rowHeight) + 'px';
      rowsEl.style.setProperty('--table-columns', tableGridColumns());

      const scrollTop = viewport.scrollTop;
      const height = viewport.clientHeight;
      const start = Math.max(0, Math.floor(scrollTop / rowHeight) - 10);
      const end = Math.min(total, Math.ceil((scrollTop + height) / rowHeight) + 10);
      rowsEl.style.transform = 'translateY(' + (start * rowHeight) + 'px)';

      if (!scanning && total === 0) {
        rowsEl.innerHTML = '<div class="empty">' + escapeHtml(emptyMessage) + '</div>';
        return;
      }

      rowsEl.innerHTML = renderTableRows(start, end);
    }

    function tableGridColumns() {
      const widths = [];
      for (let index = 0; index < Math.max(tableColumnCount, 1); index += 1) {
        widths.push((tableColumnWidths[index] || 160) + 'px');
      }
      return '72px ' + widths.join(' ');
    }

    function ensureTableColumnCount(count) {
      while (tableColumns.length < count) {
        tableColumns.push('列 ' + (tableColumns.length + 1));
      }
      tableColumnCount = Math.max(tableColumnCount, count, tableColumns.length);
      while (tableColumnWidths.length < tableColumnCount) {
        tableColumnWidths.push(160);
      }
    }

    function updateTableColumnWidths(cells) {
      ensureTableColumnCount(cells.length);
      cells.forEach((cell, index) => {
        const width = estimateTableColumnWidth(cell);
        tableColumnWidths[index] = Math.max(tableColumnWidths[index] || 160, width);
      });
    }

    function estimateTableColumnWidth(value) {
      const text = String(value || '');
      let units = 0;
      for (const ch of text.slice(0, 80)) {
        units += /[\\u2E80-\\u9FFF]/.test(ch) ? 2 : 1;
      }
      return Math.min(340, Math.max(120, units * 8 + 34));
    }

    function renderTableRows(start, end) {
      const html = [];
      for (let i = start; i < end; i += 1) {
        if (i === 0 && tableColumnCount) {
          html.push('<div class="table-row is-header">' +
            '<div class="table-cell table-row-no">#</div>' +
            tableColumns.slice(0, tableColumnCount).map((column) => '<div class="table-cell">' + escapeHtml(column) + '</div>').join('') +
            '</div>');
          continue;
        }

        const rowIndex = tableColumnCount ? i - 1 : i;
        const row = tableRows[rowIndex];
        if (!row) continue;

        const activeClass = rowIndex === activeSearchRowIndex() ? ' is-active-search' : '';
        const cells = [];
        for (let columnIndex = 0; columnIndex < tableColumnCount; columnIndex += 1) {
          cells.push('<div class="table-cell">' + renderCell(row.cells[columnIndex] || '', rowIndex, 'cell:' + columnIndex) + '</div>');
        }
        html.push('<div class="table-row' + activeClass + '" data-table-row-index="' + rowIndex + '">' +
          '<div class="table-cell table-row-no">' + row.rowNo + '</div>' +
          cells.join('') +
          '</div>');
      }
      return html.join('');
    }

    function renderRows(start, end) {
      const html = [];
      for (let i = start; i < end; i += 1) {
          const row = rows[i];
          const mode = colorModeForLevel(row.level);
          const activeClass = i === activeSearchRowIndex() ? ' is-active-search' : '';
          const pinnedClass = isPinned(row.lineNo) ? ' is-pinned' : '';
          const editable = toolMode === 'edit' ? ' contenteditable="true" spellcheck="false"' : '';
          html.push('<div class="row level-' + escapeAttr(row.level) + ' tone-' + mode + activeClass + pinnedClass + '" data-row-index="' + i + '">' +
            '<div class="line-no">' + row.lineNo + '</div>' +
            '<div class="time-cell">' + renderCell(row.timestamp || '', i, 'timestamp') + '</div>' +
            '<div class="level-cell">' + (row.level === 'UNKNOWN' ? '' : renderCell(row.level, i, 'level')) + '</div>' +
            '<div class="line-text" data-row-index="' + i + '"' + editable + '>' + renderCell(row.message, i, 'message') + '</div>' +
            '</div>');
      }
      return html.join('');
    }

    function setSummary(text) {
      summary.innerHTML = text;
    }

    function escapeHtml(value) {
      return String(value).replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      }[ch]));
    }

    function escapeAttr(value) {
      return String(value).replace(/[^a-zA-Z0-9_-]/g, '');
    }

    function renderCell(value, rowIndex, field) {
      if (!searchNeedle) {
        return escapeHtml(value);
      }

      const text = String(value);
      const lowerText = text.toLowerCase();
      const lowerNeedle = searchNeedle.toLowerCase();
      const parts = [];
      let cursor = 0;
      let index = lowerText.indexOf(lowerNeedle);

      while (index >= 0) {
        parts.push(escapeHtml(text.slice(cursor, index)));
        const end = index + searchNeedle.length;
        const hitClass = isActiveSearchRange(rowIndex, field, index, end) ? 'current-search-hit' : 'search-hit';
        parts.push('<span class="' + hitClass + '">' + escapeHtml(text.slice(index, end)) + '</span>');
        cursor = end;
        index = lowerText.indexOf(lowerNeedle, cursor);
      }

      parts.push(escapeHtml(text.slice(cursor)));
      return parts.join('');
    }

    function formatBytes(bytes) {
      if (bytes < 1024) return bytes + ' B';
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
      if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
      return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB';
    }

    function setActiveFilePath(filePath) {
      activeFilePath = filePath || '';
      if (!activeFilePath) {
        openFileButton.textContent = '打开日志文件';
        openFileButton.title = '打开日志文件';
        return;
      }

      openFileButton.textContent = '已打开：' + basename(activeFilePath);
      openFileButton.title = activeFilePath;
    }

    function basename(filePath) {
      return String(filePath).split(/[\\\\/]/).pop() || filePath;
    }

    apply.addEventListener('click', requestFilter);
    openFileButton.addEventListener('click', () => {
      vscode.postMessage({ type: 'openFile' });
    });
    contentSearch.addEventListener('input', () => {
      updateContentSearch();
    });
    contentSearch.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        jumpSearch(event.shiftKey ? -1 : 1);
      }
      if (event.key === 'Escape') {
        contentSearch.value = '';
        searchNeedle = '';
        searchMatches = [];
        activeSearchMatch = -1;
        render();
      }
    });
    searchPrev.addEventListener('click', () => jumpSearch(-1));
    searchNext.addEventListener('click', () => jumpSearch(1));
    sheetSelect.addEventListener('change', () => {
      if (syncingSheetSelect || readerMode !== 'table' || !sheetSelect.value) return;
      viewport.scrollTop = 0;
      vscode.postMessage({ type: 'selectTableSheet', sheetName: sheetSelect.value });
    });
    settingsButton.addEventListener('click', openSettings);
    clearPins.addEventListener('click', clearPinnedRows);
    copyRowAction.addEventListener('click', () => {
      copyFromContextRow();
      closeRowContextMenu();
    });
    pasteRowAction.addEventListener('click', () => {
      requestPasteIntoContextRow();
      closeRowContextMenu();
    });
    pinRowAction.addEventListener('click', () => {
      togglePin(contextMenuRowIndex);
      closeRowContextMenu();
    });
    pinList.addEventListener('click', (event) => {
      const item = event.target.closest('.pin-item[data-line-no]');
      if (!item) return;

      jumpToLineNo(Number(item.dataset.lineNo));
    });
    rowsEl.addEventListener('contextmenu', (event) => {
      const rowEl = event.target.closest('.row[data-row-index]');
      if (!rowEl) return;

      openRowContextMenu(event, Number(rowEl.dataset.rowIndex));
    });
    window.addEventListener('click', (event) => {
      if (rowContextMenu.hidden || rowContextMenu.contains(event.target)) return;
      closeRowContextMenu();
    });
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        closeRowContextMenu();
      }
    });
    settingsClose.addEventListener('click', closeSettings);
    settingsBackdrop.addEventListener('click', (event) => {
      if (event.target === settingsBackdrop) closeSettings();
    });
    colorSettings.addEventListener('input', (event) => {
      if (event.target.id === 'fontSizeRange' || event.target.id === 'fontSizeNumber') {
        setLogFontSize(event.target.value);
      }
    });
    colorSettings.addEventListener('click', (event) => {
      const modeButton = event.target.closest('button[data-tool-mode]');
      if (modeButton) {
        setToolMode(modeButton.dataset.toolMode);
        return;
      }

      const wrapButton = event.target.closest('button[data-wrap-lines]');
      if (wrapButton) {
        setWrapLines(wrapButton.dataset.wrapLines === 'true');
        return;
      }

      const button = event.target.closest('button[data-level][data-mode]');
      if (!button) return;

      setColorMode(button.dataset.level, button.dataset.mode);
    });
    toggleTags.addEventListener('click', () => setTagsCollapsed(!tagsCollapsed));
    addInclude.addEventListener('click', () => addTag('include'));
    addExclude.addEventListener('click', () => addTag('exclude'));
    tagDialogCancel.addEventListener('click', closeTagDialog);
    tagDialogSave.addEventListener('click', saveTagDialog);
    tagDialogBackdrop.addEventListener('click', (event) => {
      if (event.target === tagDialogBackdrop) closeTagDialog();
    });
    tagDialogInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') saveTagDialog();
      if (event.key === 'Escape') closeTagDialog();
    });
    window.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        contentSearch.focus();
        contentSearch.select();
      }
    });
    tagList.addEventListener('click', (event) => {
      const button = event.target.closest('.tag-remove');
      if (!button) return;

      event.stopPropagation();
      removeTag(Number(button.dataset.id));
    });
    tagList.addEventListener('dblclick', (event) => {
      const chip = event.target.closest('.tag-chip');
      if (!chip) return;

      editTag(Number(chip.dataset.id));
    });
    rowsEl.addEventListener('input', (event) => {
      const cell = event.target.closest('.line-text[data-row-index]');
      if (!cell || toolMode !== 'edit') return;

      const row = rows[Number(cell.dataset.rowIndex)];
      if (!row) return;

      row.message = cell.textContent || '';
      row.text = row.timestamp && row.level !== 'UNKNOWN'
        ? '[' + row.timestamp + ']-[' + row.level + '] ' + row.message
        : row.message;
      if (searchNeedle) {
        rebuildSearchMatches();
      }
    });
    startTime.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') requestFilter();
    });
    endTime.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') requestFilter();
    });
    enableHorizontalTagScroll(tagList);
    viewport.addEventListener('scroll', () => {
      closeRowContextMenu();
      render();
    });

    window.addEventListener('message', (event) => {
      const message = event.data;
      if (message.type === 'empty') {
        scanning = false;
        setReaderMode('log');
        clearLogRows();
        clearTableRows();
        clearPinnedRows();
        emptyMessage = '请选择一个文件';
        setActiveFilePath('');
        setSummary('请选择一个文件');
        render();
      }
      if (message.type === 'fileChanging') {
        timeValuesHydrated = false;
        startTime.value = '';
        endTime.value = '';
        renderSheetOptions([], '');
        contentSearch.value = '';
        searchNeedle = '';
        clearLogRows();
        clearTableRows();
        viewport.scrollTop = 0;
        render();
      }
      if (message.type === 'tablePlaceholder') {
        scanning = false;
        setReaderMode('table');
        clearLogRows();
        clearTableRows();
        clearPinnedRows();
        renderSheetOptions([], '');
        emptyMessage = message.tableKind === 'xlsx' || message.tableKind === 'xls'
          ? 'XLS 暂未支持，请优先使用 XLSX'
          : '当前表格类型暂不支持';
        setActiveFilePath(message.filePath);
        setSummary('已识别为表格文件，当前类型暂未接入读取');
        render();
      }
      if (message.type === 'tableStarted') {
        scanning = true;
        lastMaxRows = message.maxRows;
        setReaderMode('table');
        clearLogRows();
        clearTableRows();
        clearPinnedRows();
        renderSheetOptions(message.sheets || [], message.activeSheet || '');
        emptyMessage = '表格中没有数据';
        setActiveFilePath(message.filePath);
        setSummary('正在读取表格...');
        render();
      }
      if (message.type === 'tableHeader') {
        tableColumns.length = 0;
        tableColumns.push(...message.columns);
        tableColumnWidths.length = 0;
        ensureTableColumnCount(tableColumns.length);
        updateTableColumnWidths(tableColumns);
        render();
      }
      if (message.type === 'tableRows') {
        tableRows.push(...message.rows);
        for (const row of message.rows) {
          ensureTableColumnCount(row.cells.length);
          updateTableColumnWidths(row.cells);
        }
        if (searchNeedle) {
          rebuildSearchMatches();
          if (activeSearchMatch < 0 && searchMatches.length) {
            activeSearchMatch = 0;
            jumpToActiveSearch();
            return;
          }
        }
        setSummary('正在读取表格，已显示 <strong>' + tableRows.length + '</strong> 行');
        render();
      }
      if (message.type === 'tableFinished') {
        scanning = false;
        const capped = message.truncated ? '，显示 <strong>' + message.displayed + '</strong> 行，已截断到 ' + lastMaxRows + ' 行' : '';
        setSummary('表格 <strong>' + Math.max(0, message.totalRows - 1) + '</strong> 行，大小 <strong>' + formatBytes(message.fileSize) + '</strong>' + capped);
        if (searchNeedle) {
          rebuildSearchMatches();
          if (searchMatches.length && activeSearchMatch < 0) {
            activeSearchMatch = 0;
            jumpToActiveSearch();
            return;
          }
        }
        render();
      }
      if (message.type === 'scanStarted') {
        scanning = true;
        lastMaxRows = message.maxRows;
        setReaderMode('log');
        clearLogRows();
        clearTableRows();
        emptyMessage = '没有匹配的日志行';
        if (pinFilePath && pinFilePath !== message.filePath) {
          pinnedRows = [];
          pinFilePath = message.filePath;
          persistState();
          renderPins();
        }
        setActiveFilePath(message.filePath);
        setSummary('正在扫描...');
        render();
      }
      if (message.type === 'rows') {
        rows.push(...message.rows);
        if (searchNeedle) {
          rebuildSearchMatches();
          if (activeSearchMatch < 0 && searchMatches.length) {
            activeSearchMatch = 0;
            jumpToActiveSearch();
            return;
          }
        }
        setSummary('正在扫描，已显示 <strong>' + rows.length + '</strong> 行');
        render();
      }
      if (message.type === 'scanFinished') {
        scanning = false;
        if (!timeValuesHydrated) {
          if (message.minTime) startTime.value = message.minTime;
          if (message.maxTime) endTime.value = message.maxTime;
          timeValuesHydrated = true;
        }
        const capped = message.truncated ? '，显示 <strong>' + message.displayed + '</strong> 行，已截断到 ' + lastMaxRows + ' 行' : '';
        setSummary('扫描 <strong>' + message.totalLines + '</strong> 行，匹配 <strong>' + message.matched + '</strong> 行，大小 <strong>' + formatBytes(message.fileSize) + '</strong>' + capped);
        if (restorePendingScroll()) {
          return;
        }
        if (searchNeedle) {
          rebuildSearchMatches();
          if (searchMatches.length && activeSearchMatch < 0) {
            activeSearchMatch = 0;
            jumpToActiveSearch();
            return;
          }
        }
        render();
      }
      if (message.type === 'scanFailed') {
        scanning = false;
        setSummary('读取失败：' + escapeHtml(message.message));
        render();
      }
      if (message.type === 'pasteText') {
        pasteIntoContextRow(message.text || '');
      }
    });

    setActiveFilePath('');
    applyLogFontSize();
    viewport.classList.toggle('wrap-lines', wrapLines);
    setTagsCollapsed(tagsCollapsed);
    renderTags();
    renderPins();
    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`;
  }
}

function parseLine(lineNo: number, text: string): LogLine {
  const cleanText = stripAnsiSequences(text);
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

  return { lineNo, level: 'UNKNOWN', text: cleanText, message: cleanText };
}

function detectReaderMode(filePath: string): ReaderMode {
  const tableKind = detectTableKind(filePath);
  if (tableKind !== 'unknown') {
    return 'table';
  }

  return 'log';
}

function detectTableKind(filePath: string): TableKind {
  const baseName = path.basename(filePath).toLowerCase();
  const extension = path.extname(baseName);
  if (extension === '.csv') return 'csv';
  if (extension === '.tsv') return 'tsv';
  if (extension === '.xlsx') return 'xlsx';
  if (extension === '.xls') return 'xls';
  return 'unknown';
}

function normalizeTableHeaders(cells: string[]): string[] {
  const seen = new Map<string, number>();
  return cells.map((cell, index) => {
    const fallback = `列 ${index + 1}`;
    const base = cell.trim() || fallback;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base} (${count + 1})`;
  });
}

function tableRowToTextCells(row: unknown[]): string[] {
  return row.map((cell) => tableCellToText(cell));
}

function tableCellToText(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  }

  return String(value);
}

function isDelimitedRecordComplete(record: string): boolean {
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

function parseDelimitedRow(record: string, delimiter: string): string[] {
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

function stripAnsiSequences(value: string): string {
  return value.replace(/\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g, '');
}

function normalizeLevel(value: string | undefined): Level {
  const level = value?.toUpperCase();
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

function normalizeTimestamp(value: string): string {
  const trimmed = value.trim().replace(/\//g, '-').replace(',', '.');
  if (/^\d{2}-\d{2}[ T]/.test(trimmed)) {
    return `${new Date().getFullYear()}-${trimmed}`;
  }

  return trimmed;
}

function normalizeFilter(filter: Partial<FilterRequest>): NormalizedFilter {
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

function matches(line: LogLine, filter: NormalizedFilter): boolean {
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

function parseLogTime(value: string): number | undefined {
  return parseLogTimestamp(value)?.timestampMs;
}

function getReaderConfiguration(key: 'maxRows' | 'readChunkSize', defaultValue: number): number {
  const readerConfiguration = vscode.workspace.getConfiguration('reader');
  const readerInspection = readerConfiguration.inspect<number>(key);
  if (hasConfiguredValue(readerInspection)) {
    return readerConfiguration.get<number>(key, defaultValue);
  }

  return vscode.workspace.getConfiguration('logReader').get<number>(key, defaultValue);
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

function getNonce() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let text = '';
  for (let i = 0; i < 32; i += 1) {
    text += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return text;
}
