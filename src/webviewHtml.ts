import type { ReaderWebviewSettings } from './types';

export type ReaderWebviewHtmlOptions = {
  nonce: string;
  cspSource: string;
  initialSettings: ReaderWebviewSettings;
};

export function getReaderWebviewHtml(options: ReaderWebviewHtmlOptions): string {
  const { nonce, cspSource: style } = options;
  const initialSettings = escapeScriptJson(options.initialSettings);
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
    --json-side-width: min(520px, max(320px, 34vw));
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
    grid-template-columns: minmax(0, 1fr) auto auto;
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
  .top-row {
    display: grid;
    grid-template-columns: minmax(88px, 150px) minmax(240px, 1.2fr) minmax(0, 1fr) 28px;
    column-gap: 10px;
    align-items: center;
    min-width: 0;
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
  .compact-field {
    display: grid;
    grid-template-columns: max-content 240px;
    gap: 6px;
    align-items: center;
    flex: 0 0 auto;
    min-width: 0;
  }
  .compact-field label {
    color: var(--vscode-descriptionForeground);
    font-size: 11px;
    white-space: nowrap;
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
  .tag-row.is-collapsed .tag-list {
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
  .file-path {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .file-button {
    width: 100%;
    min-width: 0;
    padding: 0 8px;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .file-button:hover {
    background: var(--vscode-button-hoverBackground);
  }
  .search-control {
    display: grid;
    grid-template-columns: minmax(160px, 1fr) 24px 24px minmax(52px, max-content);
    gap: 4px;
    align-items: center;
    min-width: 0;
  }
  .search-control .icon-btn {
    width: 24px;
    height: 24px;
    font-size: 13px;
    line-height: 24px;
  }
  .search-counter {
    min-width: 52px;
    box-sizing: border-box;
    padding: 0 5px;
    color: var(--vscode-descriptionForeground);
    font-family: var(--vscode-editor-font-family), monospace;
    font-size: 11px;
    line-height: 28px;
    text-align: right;
    white-space: nowrap;
    user-select: none;
  }
  .search-counter.is-empty {
    visibility: hidden;
  }
  .mode-controls {
    display: flex;
    gap: 12px;
    align-items: center;
    margin-left: 8px;
    min-width: 0;
    height: 28px;
    overflow-x: auto;
    overflow-y: hidden;
    scrollbar-width: none;
    cursor: grab;
  }
  .mode-controls::-webkit-scrollbar {
    display: none;
  }
  .mode-controls.is-drag-scrolling {
    cursor: grabbing;
  }
  .mode-panel {
    display: flex;
    gap: 10px;
    align-items: center;
    min-width: max-content;
  }
  .mode-panel.log-only .compact-field {
    grid-template-columns: max-content 190px;
  }
  .mode-panel.table-only,
  body.mode-table .mode-panel.log-only {
    display: none;
  }
  body.mode-table .mode-panel.table-only {
    display: flex;
  }
  .truncation-row {
    box-sizing: border-box;
    min-width: max-content;
    height: var(--row-height);
    padding: 0 12px;
    color: var(--vscode-descriptionForeground);
    line-height: var(--row-height);
    white-space: nowrap;
    border-top: 1px solid color-mix(in srgb, var(--vscode-panel-border) 68%, transparent);
    background: color-mix(in srgb, var(--vscode-editorWarning-foreground) 8%, transparent);
  }
  .scan-status {
    position: fixed;
    right: 14px;
    bottom: 14px;
    z-index: 24;
    max-width: min(560px, calc(100vw - 28px));
    box-sizing: border-box;
    padding: 7px 10px;
    border: 1px solid color-mix(in srgb, var(--vscode-focusBorder) 55%, var(--vscode-panel-border));
    border-radius: 5px;
    color: var(--vscode-foreground);
    background: color-mix(in srgb, var(--vscode-sideBar-background) 92%, var(--vscode-focusBorder) 8%);
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.28);
    font-size: 12px;
    line-height: 1.5;
    pointer-events: none;
  }
  .scan-status[hidden] {
    display: none;
  }
  .scan-status strong {
    color: var(--vscode-textLink-foreground);
    font-weight: 700;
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
  .json-side-panel {
    position: relative;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    width: var(--json-side-width);
    min-width: 280px;
    max-width: min(960px, 78vw);
    min-height: 0;
    border-left: 1px solid var(--vscode-panel-border);
    background: var(--vscode-sideBar-background);
  }
  .json-side-panel[hidden] {
    display: none;
  }
  .json-side-resize {
    position: absolute;
    left: -4px;
    top: 0;
    bottom: 0;
    z-index: 2;
    width: 8px;
    cursor: col-resize;
  }
  .json-side-resize::after {
    content: "";
    position: absolute;
    left: 3px;
    top: 0;
    bottom: 0;
    width: 1px;
    background: transparent;
  }
  .json-side-resize:hover::after,
  body.is-resizing-json-side .json-side-resize::after {
    background: var(--vscode-focusBorder);
  }
  body.is-resizing-json-side {
    cursor: col-resize;
    user-select: none;
  }
  body.is-resizing-json-side * {
    cursor: col-resize !important;
  }
  .json-side-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    height: 34px;
    padding: 0 8px;
    border-bottom: 1px solid var(--vscode-panel-border);
    color: var(--vscode-foreground);
    font-size: 12px;
    font-weight: 600;
  }
  .json-side-actions {
    display: flex;
    gap: 6px;
  }
  .json-side-actions button {
    height: 24px;
    padding: 0 8px;
    font-size: 12px;
  }
  .json-side-panel .json-content {
    border: 0;
    border-radius: 0;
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
  .json-fragment {
    display: inline-flex;
    align-items: center;
    max-width: 520px;
    height: 21px;
    margin: 0 2px;
    padding: 0 7px;
    border: 1px solid color-mix(in srgb, var(--vscode-textLink-foreground) 45%, transparent);
    border-radius: 4px;
    color: var(--vscode-textLink-foreground);
    background: color-mix(in srgb, var(--vscode-textLink-foreground) 12%, transparent);
    font: inherit;
    line-height: 19px;
    vertical-align: baseline;
  }
  .json-fragment:hover {
    background: color-mix(in srgb, var(--vscode-textLink-foreground) 20%, transparent);
  }
  .json-fragment.has-json-search {
    outline: 1px solid var(--vscode-editor-findMatchHighlightBackground);
  }
  .json-fragment.is-active-json-search {
    color: #1f1a00;
    outline: 2px solid #fff2a8;
    outline-offset: 1px;
    background: #ffd84d;
    box-shadow: 0 0 0 1px #9f7d00;
  }
  .json-fragment.is-open-json {
    color: #001f2a;
    border-color: #2bb8c8;
    outline: 2px solid #9cf2ff;
    outline-offset: 1px;
    background: #55d9e8;
    box-shadow: 0 0 0 1px #167d8b;
  }
  .json-chip-label {
    margin-right: 6px;
    font-weight: 700;
  }
  .json-chip-preview {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .timestamp-fragment {
    display: inline-block;
    margin: 0 2px;
    padding: 0 4px;
    border-radius: 3px;
    color: var(--vscode-descriptionForeground);
    background: color-mix(in srgb, var(--vscode-foreground) 8%, transparent);
    white-space: nowrap;
  }
  .merged-row {
    background: color-mix(in srgb, var(--vscode-textLink-foreground) 7%, transparent);
  }
  .merged-row.is-active-search {
    background: color-mix(in srgb, #ffd84d 28%, transparent);
    box-shadow: inset 3px 0 0 #ffd84d;
  }
  .merge-fragment {
    display: inline-flex;
    align-items: center;
    max-width: 760px;
    height: 21px;
    margin: 0 2px;
    padding: 0 7px;
    border: 1px solid color-mix(in srgb, var(--vscode-textLink-foreground) 38%, transparent);
    border-radius: 4px;
    color: var(--vscode-textLink-foreground);
    background: color-mix(in srgb, var(--vscode-textLink-foreground) 10%, transparent);
    font: inherit;
    line-height: 19px;
    vertical-align: baseline;
  }
  .merge-fragment:hover {
    background: color-mix(in srgb, var(--vscode-textLink-foreground) 18%, transparent);
  }
  .merge-chip-count {
    font-weight: 700;
  }
  .merge-chip-count:not(:last-child) {
    margin-right: 8px;
  }
  .merge-chip-source {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .search-hit {
    color: var(--vscode-editor-findMatchForeground, inherit);
    background: color-mix(in srgb, var(--vscode-editor-findMatchHighlightBackground, var(--vscode-editorWarning-foreground)) 72%, transparent);
    border-radius: 2px;
  }
  .current-search-hit {
    color: #1f1a00;
    background: #ffd84d;
    outline: 2px solid #fff2a8;
    outline-offset: 1px;
    box-shadow: 0 0 0 1px #9f7d00;
    border-radius: 2px;
    font-weight: 700;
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
  .context-source {
    box-sizing: border-box;
    max-width: 520px;
    padding: 6px 8px 5px;
    color: var(--vscode-descriptionForeground);
    font-family: var(--vscode-editor-font-family), monospace;
    font-size: 12px;
    line-height: 18px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    user-select: none;
    pointer-events: none;
  }
  .context-separator {
    height: 1px;
    margin: 3px 0 4px;
    background: var(--vscode-menu-separatorBackground, var(--vscode-panel-border));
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
  .table-data-cell[contenteditable="true"] {
    outline: 1px solid transparent;
    cursor: text;
  }
  .table-data-cell[contenteditable="true"]:focus {
    outline-color: var(--vscode-focusBorder);
    background: color-mix(in srgb, var(--vscode-input-background) 62%, transparent);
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
  .json-dialog {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    width: min(920px, calc(100vw - 36px));
    height: min(76vh, 760px);
    box-sizing: border-box;
  }
  .json-dialog-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 10px;
  }
  .json-dialog-actions {
    display: flex;
    gap: 8px;
  }
  .json-dialog-actions .secondary {
    color: var(--vscode-button-secondaryForeground);
    background: var(--vscode-button-secondaryBackground);
  }
  .json-dialog-actions .secondary:hover {
    background: var(--vscode-button-secondaryHoverBackground);
  }
  .json-content {
    min-height: 0;
    margin: 0;
    padding: 10px;
    overflow: auto;
    border: 1px solid var(--vscode-panel-border);
    border-radius: 4px;
    color: var(--vscode-editor-foreground);
    background: var(--vscode-editor-background);
    font-family: var(--vscode-editor-font-family), monospace;
    font-size: var(--log-font-size);
    line-height: 1.5;
    white-space: pre;
  }
  .dialog-title {
    margin-bottom: 10px;
    font-weight: 600;
  }
  .json-dialog-header .dialog-title {
    margin-bottom: 0;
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
  @media (max-width: 760px) {
    .top-row {
      grid-template-columns: minmax(76px, 112px) minmax(150px, 1fr) minmax(0, 0.9fr) 28px;
    }
    .compact-field {
      grid-template-columns: max-content 210px;
    }
    .mode-panel.log-only .compact-field {
      grid-template-columns: max-content 160px;
    }
  }
  </style>
</head>
<body>
  <div class="toolbar">
  <div class="top-row">
    <button id="openFileButton" class="file-button" title="打开文件">打开文件</button>
    <div class="search-control">
      <input id="contentSearch" type="search" placeholder="搜索">
      <button id="searchPrev" class="icon-btn" title="上一个搜索结果">‹</button>
      <button id="searchNext" class="icon-btn" title="下一个搜索结果">›</button>
      <span id="searchCounter" class="search-counter is-empty">0/0</span>
    </div>
    <div id="modeControls" class="mode-controls">
      <div class="mode-panel log-only">
        <div class="compact-field">
          <label for="startTime">开始</label>
          <input id="startTime" type="text" placeholder="10 或 2026-04-24 10:00:00.000">
        </div>
        <div class="compact-field">
          <label for="endTime">结束</label>
          <input id="endTime" type="text" placeholder="34 表示直到最后">
        </div>
        <button id="apply">过滤</button>
      </div>
      <div class="mode-panel table-only">
        <div class="compact-field">
          <label for="sheetSelect">工作表</label>
          <select id="sheetSelect"></select>
        </div>
      </div>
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
  </div>
  </div>
  <div class="main-area">
  <div id="viewport">
    <div id="spacer"></div>
    <div id="rows"></div>
    <div id="scanStatus" class="scan-status" hidden></div>
  </div>
  <aside id="pinPanel" class="pin-panel" hidden>
    <div class="pin-header">
      <span>钉住行</span>
      <button id="clearPins" class="pin-clear" title="清空钉住行">x</button>
    </div>
    <div id="pinList" class="pin-list"></div>
  </aside>
  <aside id="jsonSidePanel" class="json-side-panel" hidden>
    <div id="jsonSideResizeHandle" class="json-side-resize" title="拖拽调整 JSON 面板宽度"></div>
    <div class="json-side-header">
      <span>JSON 内容</span>
      <div class="json-side-actions">
        <button id="jsonSideCopyAction">复制</button>
        <button id="jsonSideClose">关闭</button>
      </div>
    </div>
    <pre id="jsonSideContent" class="json-content"></pre>
  </aside>
  </div>
  <div id="rowContextMenu" class="context-menu" hidden>
  <div id="rowSourceInfo" class="context-source" hidden></div>
  <div id="rowSourceSeparator" class="context-separator" hidden></div>
  <button id="copyRowAction">复制</button>
  <button id="searchSelectionAction">搜索</button>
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
  <div id="jsonDialogBackdrop" class="dialog-backdrop" hidden>
  <div class="dialog json-dialog" role="dialog" aria-modal="true" aria-labelledby="jsonDialogTitle">
    <div class="json-dialog-header">
      <div id="jsonDialogTitle" class="dialog-title">JSON 内容</div>
      <div class="json-dialog-actions">
        <button id="jsonCopyAction" class="secondary">复制</button>
        <button id="jsonDialogClose">关闭</button>
      </div>
    </div>
    <pre id="jsonDialogContent" class="json-content"></pre>
  </div>
  </div>
  <script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const initialReaderSettings = ${initialSettings};
  let rowHeight = 24;
  let readerMode = 'log';
  const rows = [];
  let logDisplayItems = [];
  let logDisplayItemsDirty = true;
  const tableRows = [];
  const tableColumns = [];
  const tableColumnWidths = [];
  let tableColumnCount = 0;
  const viewport = document.getElementById('viewport');
  const spacer = document.getElementById('spacer');
  const rowsEl = document.getElementById('rows');
  const scanStatus = document.getElementById('scanStatus');
  const pinPanel = document.getElementById('pinPanel');
  const pinList = document.getElementById('pinList');
  const clearPins = document.getElementById('clearPins');
  const rowContextMenu = document.getElementById('rowContextMenu');
  const rowSourceInfo = document.getElementById('rowSourceInfo');
  const rowSourceSeparator = document.getElementById('rowSourceSeparator');
  const copyRowAction = document.getElementById('copyRowAction');
  const searchSelectionAction = document.getElementById('searchSelectionAction');
  const pasteRowAction = document.getElementById('pasteRowAction');
  const pinRowAction = document.getElementById('pinRowAction');
  const openFileButton = document.getElementById('openFileButton');
  const modeControls = document.getElementById('modeControls');
  const startTime = document.getElementById('startTime');
  const endTime = document.getElementById('endTime');
  const sheetSelect = document.getElementById('sheetSelect');
  const contentSearch = document.getElementById('contentSearch');
  const searchCounter = document.getElementById('searchCounter');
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
  const jsonDialogBackdrop = document.getElementById('jsonDialogBackdrop');
  const jsonDialogContent = document.getElementById('jsonDialogContent');
  const jsonDialogClose = document.getElementById('jsonDialogClose');
  const jsonCopyAction = document.getElementById('jsonCopyAction');
  const jsonSidePanel = document.getElementById('jsonSidePanel');
  const jsonSideContent = document.getElementById('jsonSideContent');
  const jsonSideClose = document.getElementById('jsonSideClose');
  const jsonSideCopyAction = document.getElementById('jsonSideCopyAction');
  const jsonSideResizeHandle = document.getElementById('jsonSideResizeHandle');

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
  let truncationNotice = '';
  let syncingSheetSelect = false;
  const persistedState = vscode.getState() || {};
  let currentJsonDialogText = '';
  let activeJsonFragmentId = '';
  let autoOpenedJsonFragmentId = '';
  let currentJsonSearchOrdinal = -1;
  let jsonViewMode = initialReaderSettings.jsonViewMode === 'side' ? 'side' : 'modal';
  let foldedSearchMode = normalizeFoldedSearchMode(initialReaderSettings.foldedSearchMode);
  let sourceInfoMode = initialReaderSettings.sourceInfoMode === 'hide' ? 'hide' : 'show';
  let mergeSameSourceThreshold = clampNumber(initialReaderSettings.mergeSameSourceThreshold, 0, 10000, 0);
  let jsonSideWidth = clampJsonSideWidth(persistedState.jsonSideWidth);
  let jsonSideResizeState = null;
  const jsonFragments = new Map();
  const expandedMergeGroups = new Set();
  const autoExpandedSearchGroups = new Set();
  const colorModes = {
    INFO: initialReaderSettings.colorModes?.INFO || 'text',
    WARNING: initialReaderSettings.colorModes?.WARNING || 'text',
    ERROR: initialReaderSettings.colorModes?.ERROR || 'text',
  };
  let toolMode = initialReaderSettings.toolMode || 'read';
  let logFontSize = clampNumber(initialReaderSettings.logFontSize, 10, 28, 13);
  let tagsCollapsed = persistedState.tagsCollapsed === true;
  let wrapLines = initialReaderSettings.wrapLines === true;
  let pinFilePath = persistedState.pinFilePath || '';
  let pinnedRows = Array.isArray(persistedState.pinnedRows) ? persistedState.pinnedRows : [];
  const tags = [];

  function setReaderMode(mode) {
    readerMode = mode === 'table' ? 'table' : 'log';
    document.body.classList.toggle('mode-table', readerMode === 'table');
    document.body.classList.toggle('mode-log', readerMode === 'log');
    closeRowContextMenu();
  }

  function applyToolModeClass() {
    document.body.classList.toggle('tool-edit', toolMode === 'edit');
    document.body.classList.toggle('tool-read', toolMode !== 'edit');
  }

  function clearLogRows() {
    rows.length = 0;
    activeJsonFragmentId = '';
    autoOpenedJsonFragmentId = '';
    currentJsonSearchOrdinal = -1;
    expandedMergeGroups.clear();
    autoExpandedSearchGroups.clear();
    truncationNotice = '';
    searchMatches = [];
    activeSearchMatch = -1;
    invalidateLogDisplayItems();
  }

  function clearTableRows() {
    tableRows.length = 0;
    activeJsonFragmentId = '';
    autoOpenedJsonFragmentId = '';
    currentJsonSearchOrdinal = -1;
    tableColumns.length = 0;
    tableColumnWidths.length = 0;
    tableColumnCount = 0;
    truncationNotice = '';
    searchMatches = [];
    activeSearchMatch = -1;
  }

  function invalidateLogDisplayItems() {
    logDisplayItemsDirty = true;
  }

  function currentLogDisplayItems() {
    if (logDisplayItemsDirty) {
      logDisplayItems = buildLogDisplayItems();
      logDisplayItemsDirty = false;
    }
    return logDisplayItems;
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
      const items = currentLogDisplayItems();
      const index = Math.max(0, Math.min(items.length - 1, Math.floor(viewport.scrollTop / rowHeight)));
      return lineNoForDisplayItem(items[index]);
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
    const lineNo = Number(candidate.getAttribute('data-line-no'));
    if (Number.isFinite(lineNo)) {
      return lineNo;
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
    invalidateLogDisplayItems();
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
    invalidateLogDisplayItems();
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
    const selected = selectedText().trim();
    searchSelectionAction.disabled = !selected;
    searchSelectionAction.title = selected ? '搜索选中文本' : '先选中要搜索的文本';
    pinRowAction.textContent = isPinned(row.lineNo) ? '取消钉住' : '钉住';
    pasteRowAction.disabled = toolMode !== 'edit';
    pasteRowAction.title = toolMode === 'edit' ? '粘贴到当前日志内容' : '切换到编辑模式后可粘贴';
    renderContextSourceInfo(row);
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

  function renderContextSourceInfo(row) {
    const source = sourceInfoForRow(row);
    const visible = sourceInfoMode === 'hide' && Boolean(source);
    rowSourceInfo.hidden = !visible;
    rowSourceSeparator.hidden = !visible;
    rowSourceInfo.textContent = visible ? source : '';
    rowSourceInfo.title = visible ? source : '';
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

  function searchSelectedText() {
    const text = selectedText().trim();
    if (!text) return;

    contentSearch.value = text;
    updateContentSearch();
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
    const index = displayIndexForLineNo(lineNo);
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
    const jsonViewSettings = '<div class="setting-row">' +
      '<div class="setting-level">JSON</div>' +
      '<div class="segment two" data-setting="jsonViewMode">' +
      renderJsonViewModeButton('modal', '弹窗') +
      renderJsonViewModeButton('side', '右侧') +
      '</div>' +
      '</div>';
    const sourceInfoSettings = '<div class="setting-row">' +
      '<div class="setting-level">来源</div>' +
      '<div class="segment two" data-setting="sourceInfoMode">' +
      renderSourceInfoModeButton('show', '显示') +
      renderSourceInfoModeButton('hide', '隐藏') +
      '</div>' +
      '</div>';
    const foldedSearchSettings = '<div class="setting-row">' +
      '<div class="setting-level">折叠搜索</div>' +
      '<div class="segment" data-setting="foldedSearchMode">' +
      renderFoldedSearchModeButton('skip', '跳过') +
      renderFoldedSearchModeButton('expand', '展开') +
      renderFoldedSearchModeButton('block', '整块') +
      '</div>' +
      '</div>';
    const mergeSettings = '<div class="setting-row">' +
      '<div class="setting-level">合并</div>' +
      '<input id="mergeSameSourceThreshold" type="number" min="0" max="10000" step="1" value="' + mergeSameSourceThreshold + '" title="0 关闭；连续同来源日志达到该数量时折叠">' +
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
    const logSettings = readerMode === 'table'
      ? ''
      : jsonViewSettings + sourceInfoSettings + foldedSearchSettings + mergeSettings + colorSettingsHtml;
    colorSettings.innerHTML = modeSettings + logSettings + fontSettings + wrapSettings;
  }

  function renderModeButton(level, mode, label) {
    const active = colorModes[level] === mode ? ' is-active' : '';
    return '<button class="' + active + '" data-level="' + level + '" data-mode="' + mode + '">' + label + '</button>';
  }

  function renderToolModeButton(mode, label) {
    const active = toolMode === mode ? ' is-active' : '';
    return '<button class="' + active + '" data-tool-mode="' + mode + '">' + label + '</button>';
  }

  function renderJsonViewModeButton(mode, label) {
    const active = jsonViewMode === mode ? ' is-active' : '';
    return '<button class="' + active + '" data-json-view-mode="' + mode + '">' + label + '</button>';
  }

  function renderFoldedSearchModeButton(mode, label) {
    const active = foldedSearchMode === mode ? ' is-active' : '';
    return '<button class="' + active + '" data-folded-search-mode="' + mode + '">' + label + '</button>';
  }

  function renderSourceInfoModeButton(mode, label) {
    const active = sourceInfoMode === mode ? ' is-active' : '';
    return '<button class="' + active + '" data-source-info-mode="' + mode + '">' + label + '</button>';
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
    updateReaderSetting('color.' + level, mode);
    renderSettings();
    render();
  }

  function setToolMode(mode) {
    toolMode = mode === 'edit' ? 'edit' : 'read';
    applyToolModeClass();
    persistState();
    updateReaderSetting('toolMode', toolMode);
    renderSettings();
    render();
  }

  function setJsonViewMode(mode) {
    jsonViewMode = mode === 'side' ? 'side' : 'modal';
    persistState();
    updateReaderSetting('jsonViewMode', jsonViewMode);
    renderSettings();
    if (currentJsonDialogText) {
      showJsonView();
    }
  }

  function setFoldedSearchMode(mode) {
    foldedSearchMode = normalizeFoldedSearchMode(mode);
    collapseAutoExpandedSearchGroups();
    collapseAutoOpenedJsonFragment();
    if (searchNeedle) {
      rebuildSearchMatches();
      activeSearchMatch = searchMatches.length ? Math.min(Math.max(activeSearchMatch, 0), searchMatches.length - 1) : -1;
    }
    persistState();
    updateReaderSetting('foldedSearchMode', foldedSearchMode);
    renderSettings();
    if (activeSearchMatch >= 0) {
      jumpToActiveSearch();
      return;
    }
    render();
  }

  function setSourceInfoMode(mode) {
    sourceInfoMode = mode === 'hide' ? 'hide' : 'show';
    if (searchNeedle) {
      rebuildSearchMatches();
      activeSearchMatch = searchMatches.length ? Math.min(Math.max(activeSearchMatch, 0), searchMatches.length - 1) : -1;
    }
    persistState();
    updateReaderSetting('sourceInfoMode', sourceInfoMode);
    renderSettings();
    render();
  }

  function setMergeSameSourceThreshold(value) {
    mergeSameSourceThreshold = Math.floor(clampNumber(value, 0, 10000, mergeSameSourceThreshold));
    collapseAutoExpandedSearchGroups();
    invalidateLogDisplayItems();
    if (searchNeedle) {
      rebuildSearchMatches();
      activeSearchMatch = searchMatches.length ? Math.min(Math.max(activeSearchMatch, 0), searchMatches.length - 1) : -1;
    }
    persistState();
    updateReaderSetting('mergeSameSourceThreshold', mergeSameSourceThreshold);
    render();
  }

  function setWrapLines(enabled) {
    wrapLines = enabled;
    viewport.classList.toggle('wrap-lines', wrapLines);
    persistState();
    updateReaderSetting('wrapLines', wrapLines);
    renderSettings();
    render();
  }

  function setLogFontSize(value) {
    logFontSize = clampNumber(value, 10, 28, logFontSize);
    applyLogFontSize();
    persistState();
    updateReaderSetting('logFontSize', logFontSize);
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

  function clampJsonSideWidth(value) {
    const max = Math.max(280, Math.min(960, Math.floor(window.innerWidth * 0.78)));
    return Math.floor(clampNumber(value, 280, max, Math.min(520, max)));
  }

  function applyJsonSideWidth() {
    jsonSideWidth = clampJsonSideWidth(jsonSideWidth);
    document.documentElement.style.setProperty('--json-side-width', jsonSideWidth + 'px');
  }

  function normalizeFoldedSearchMode(value) {
    return value === 'skip' || value === 'expand' || value === 'block' ? value : 'block';
  }

  function syncFontSizeInputs() {
    const range = document.getElementById('fontSizeRange');
    const number = document.getElementById('fontSizeNumber');
    if (range) range.value = String(logFontSize);
    if (number) number.value = String(logFontSize);
  }

  function persistState() {
    vscode.setState({ ...(vscode.getState() || {}), tagsCollapsed, pinFilePath, pinnedRows, jsonSideWidth });
  }

  function updateReaderSetting(key, value) {
    vscode.postMessage({ type: 'updateReaderSetting', key, value });
  }

  function applyReaderSettings(settings) {
    if (!settings) return;

    colorModes.INFO = settings.colorModes?.INFO || 'text';
    colorModes.WARNING = settings.colorModes?.WARNING || 'text';
    colorModes.ERROR = settings.colorModes?.ERROR || 'text';
    toolMode = settings.toolMode === 'edit' ? 'edit' : 'read';
    jsonViewMode = settings.jsonViewMode === 'side' ? 'side' : 'modal';
    foldedSearchMode = normalizeFoldedSearchMode(settings.foldedSearchMode);
    sourceInfoMode = settings.sourceInfoMode === 'hide' ? 'hide' : 'show';
    mergeSameSourceThreshold = Math.floor(clampNumber(settings.mergeSameSourceThreshold, 0, 10000, mergeSameSourceThreshold));
    collapseAutoExpandedSearchGroups();
    invalidateLogDisplayItems();
    if (searchNeedle) {
      rebuildSearchMatches();
      activeSearchMatch = searchMatches.length ? Math.min(Math.max(activeSearchMatch, 0), searchMatches.length - 1) : -1;
    }
    applyToolModeClass();
    logFontSize = clampNumber(settings.logFontSize, 10, 28, logFontSize);
    wrapLines = settings.wrapLines === true;
    viewport.classList.toggle('wrap-lines', wrapLines);
    applyLogFontSize();
    syncFontSizeInputs();
    renderSettings();
    if (currentJsonDialogText) {
      showJsonView();
    }
    render();
  }

  function colorModeForLevel(level) {
    if (level === 'WARN') return colorModes.WARNING;
    if (level === 'FATAL') return colorModes.ERROR;
    return colorModes[level] || 'none';
  }

  function enableHorizontalTagScroll(element, isValidTarget = isValidTagDragTarget) {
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
      if (event.button !== 0 || !isValidTarget(event.target)) return;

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

  function isValidModeControlDragTarget(target) {
    if (!(target instanceof Element)) return false;
    return !target.closest('input, select, button');
  }

  function updateContentSearch({ jump = true } = {}) {
    searchNeedle = contentSearch.value.trim();
    collapseAutoExpandedSearchGroups();
    collapseAutoOpenedJsonFragment();
    rebuildSearchMatches();
    activeSearchMatch = searchMatches.length ? 0 : -1;
    updateSearchCounter();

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

    collectVisibleLogSearchMatches(lowerNeedle);
  }

  function collectVisibleLogSearchMatches(lowerNeedle) {
    for (const item of currentLogDisplayItems()) {
      if (item.type === 'row') {
        collectRowSearchMatches(item.rowIndex, lowerNeedle);
        continue;
      }

      if (item.expanded) {
        continue;
      }

      if (foldedSearchMode === 'skip') {
        continue;
      }

      if (foldedSearchMode === 'block') {
        collectFoldedBlockSearchMatch(item, lowerNeedle);
        continue;
      }

      for (let rowIndex = item.startIndex; rowIndex <= item.endIndex; rowIndex += 1) {
        collectRowSearchMatches(rowIndex, lowerNeedle);
      }
    }
  }

  function collectRowSearchMatches(rowIndex, lowerNeedle) {
    const row = rows[rowIndex];
    if (!row) return;

    collectSearchMatches(rowIndex, 'timestamp', row.timestamp || '', lowerNeedle);
    collectSearchMatches(rowIndex, 'level', row.level === 'UNKNOWN' ? '' : row.level, lowerNeedle);
    collectMessageSearchMatches(rowIndex, displayMessageForRow(row), lowerNeedle);
  }

  function collectMessageSearchMatches(rowIndex, message, lowerNeedle) {
    const text = String(message || '');
    const fragments = findJsonFragments(text);
    if (!fragments.length) {
      collectSearchMatches(rowIndex, 'message', text, lowerNeedle);
      return;
    }

    let cursor = 0;
    for (const fragment of fragments) {
      collectSearchMatches(rowIndex, 'message', text.slice(cursor, fragment.start), lowerNeedle, cursor);
      if (fragment.kind === 'json') {
        collectJsonFragmentSearchMatch(rowIndex, fragment, lowerNeedle);
      } else {
        collectSearchMatches(rowIndex, 'message', fragment.raw, lowerNeedle, fragment.start);
      }
      cursor = fragment.end;
    }
    collectSearchMatches(rowIndex, 'message', text.slice(cursor), lowerNeedle, cursor);
  }

  function collectJsonFragmentSearchMatch(rowIndex, fragment, lowerNeedle) {
    if (foldedSearchMode === 'skip') {
      return;
    }

    if (foldedSearchMode === 'block') {
      if (stringHasNeedle(fragment.raw, lowerNeedle)
        || stringHasNeedle(fragment.pretty || '', lowerNeedle)
        || stringHasNeedle(fragment.preview || '', lowerNeedle)) {
        searchMatches.push({
          rowIndex,
          field: '__json__',
          start: fragment.start,
          end: fragment.end,
        });
      }
      return;
    }

    collectSearchMatches(rowIndex, 'message', fragment.raw, lowerNeedle, fragment.start);
  }

  function collectFoldedBlockSearchMatch(item, lowerNeedle) {
    for (let rowIndex = item.startIndex; rowIndex <= item.endIndex; rowIndex += 1) {
      if (rowHasSearchMatch(rows[rowIndex], lowerNeedle)) {
        searchMatches.push({
          rowIndex: item.startIndex,
          field: '__folded__',
          start: 0,
          end: 0,
          foldedKey: item.key,
          foldedType: item.type,
          foldedStartIndex: item.startIndex,
          foldedEndIndex: item.endIndex,
        });
        return;
      }
    }
  }

  function rowHasSearchMatch(row, lowerNeedle) {
    if (!row) return false;
    return stringHasNeedle(row.timestamp || '', lowerNeedle)
      || stringHasNeedle(row.level === 'UNKNOWN' ? '' : row.level, lowerNeedle)
      || stringHasNeedle(displayMessageForRow(row), lowerNeedle);
  }

  function stringHasNeedle(value, lowerNeedle) {
    return String(value).toLowerCase().includes(lowerNeedle);
  }

  function collectSearchMatches(rowIndex, field, value, lowerNeedle, baseOffset = 0) {
    const text = String(value);
    const lowerText = text.toLowerCase();
    let start = lowerText.indexOf(lowerNeedle);
    while (start >= 0) {
      searchMatches.push({ rowIndex, field, start: baseOffset + start, end: baseOffset + start + searchNeedle.length });
      start = lowerText.indexOf(lowerNeedle, start + searchNeedle.length);
    }
  }

  function updateSearchCounter() {
    const total = searchNeedle ? searchMatches.length : 0;
    const current = total > 0 && activeSearchMatch >= 0
      ? Math.min(total, activeSearchMatch + 1)
      : 0;
    searchCounter.classList.toggle('is-empty', !searchNeedle);
    searchCounter.textContent = searchNeedle ? current + '/' + total : '';
    searchCounter.title = searchNeedle
      ? total > 0 ? '当前搜索结果 ' + current + ' / ' + total : '没有搜索结果'
      : '';
    searchPrev.disabled = total === 0;
    searchNext.disabled = total === 0;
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
      updateSearchCounter();
      render();
      return;
    }

    activeSearchMatch = activeSearchMatch < 0
      ? direction > 0 ? 0 : searchMatches.length - 1
      : (activeSearchMatch + direction + searchMatches.length) % searchMatches.length;
    updateSearchCounter();
    jumpToActiveSearch();
  }

  function jumpToActiveSearch() {
    const match = searchMatches[activeSearchMatch];
    if (!match) {
      collapseAutoExpandedSearchGroups();
      collapseAutoOpenedJsonFragment();
      updateSearchCounter();
      render();
      return;
    }

    updateSearchCounter();
    if (readerMode !== 'table') {
      syncAutoExpandedSearchGroup(match);
      syncAutoExpandedJsonFragment(match);
    } else {
      collapseAutoOpenedJsonFragment();
    }

    const visualIndex = readerMode === 'table'
      ? tableColumnCount ? match.rowIndex + 1 : match.rowIndex
      : displayIndexForLogRow(match.rowIndex);
    viewport.scrollTop = Math.max(0, visualIndex * rowHeight - Math.floor(viewport.clientHeight / 3));
    render();
  }

  function activeSearchRowIndex() {
    return activeSearchMatch >= 0 ? searchMatches[activeSearchMatch]?.rowIndex ?? -1 : -1;
  }

  function syncAutoExpandedSearchGroup(match) {
    if (foldedSearchMode !== 'expand' || !match || match.field === '__folded__') {
      collapseAutoExpandedSearchGroups();
      return;
    }

    const item = foldedItemForRowIndex(match.rowIndex);
    if (!item) {
      collapseAutoExpandedSearchGroups();
      return;
    }

    let changed = collapseAutoExpandedSearchGroups(item.key);
    if (!expandedMergeGroups.has(item.key)) {
      expandedMergeGroups.add(item.key);
      autoExpandedSearchGroups.add(item.key);
      changed = true;
    }
    if (changed) {
      invalidateLogDisplayItems();
    }
  }

  function syncAutoExpandedJsonFragment(match) {
    if (foldedSearchMode !== 'expand') {
      collapseAutoOpenedJsonFragment();
      return;
    }

    const entry = jsonFragmentForSearchMatch(match);
    if (!entry) {
      collapseAutoOpenedJsonFragment();
      return;
    }

    collapseAutoOpenedJsonFragment(entry.id);
    activeJsonFragmentId = entry.id;
    autoOpenedJsonFragmentId = entry.id;
    currentJsonSearchOrdinal = entry.ordinal;
    currentJsonDialogText = entry.fragment.pretty || entry.fragment.raw || '';

    jsonDialogBackdrop.hidden = true;
    jsonDialogContent.innerHTML = '';
    applyJsonSideWidth();
    renderJsonContent(jsonSideContent, currentJsonDialogText, currentJsonSearchOrdinal);
    jsonSidePanel.hidden = false;
    updateActiveJsonHighlight();
  }

  function collapseAutoOpenedJsonFragment(exceptId = '') {
    if (!autoOpenedJsonFragmentId || autoOpenedJsonFragmentId === exceptId) {
      return;
    }

    if (activeJsonFragmentId === autoOpenedJsonFragmentId) {
      activeJsonFragmentId = '';
      currentJsonDialogText = '';
      currentJsonSearchOrdinal = -1;
      if (!jsonSidePanel.hidden) {
        jsonSidePanel.hidden = true;
        jsonSideContent.innerHTML = '';
      }
      updateActiveJsonHighlight();
    }
    autoOpenedJsonFragmentId = '';
  }

  function jsonFragmentForSearchMatch(match) {
    if (!match || (match.field !== 'message' && match.field !== '__json__')) {
      return null;
    }

    const row = rows[match.rowIndex];
    if (!row) {
      return null;
    }

    const message = displayMessageForRow(row);
    const fragments = findJsonFragments(message);
    for (const fragment of fragments) {
      if (fragment.kind !== 'json') {
        continue;
      }
      if (isJsonSearchMatchInsideRange(match, match.rowIndex, 'message', fragment.start, fragment.end)) {
        return {
          id: 'json-' + match.rowIndex + '-' + fragment.start,
          fragment,
          ordinal: jsonSearchOrdinalForMatch(match, fragment),
        };
      }
    }

    return null;
  }

  function jsonSearchOrdinalForMatch(match, fragment) {
    if (!match || !searchNeedle || match.field === '__json__') {
      return 0;
    }

    const relativeStart = match.start - fragment.start;
    if (relativeStart < 0 || relativeStart >= fragment.raw.length) {
      return -1;
    }

    const lowerRaw = fragment.raw.toLowerCase();
    const lowerNeedle = searchNeedle.toLowerCase();
    let ordinal = 0;
    let index = lowerRaw.indexOf(lowerNeedle);
    while (index >= 0) {
      if (index === relativeStart) {
        return ordinal;
      }
      if (index > relativeStart) {
        return -1;
      }
      ordinal += 1;
      index = lowerRaw.indexOf(lowerNeedle, index + lowerNeedle.length);
    }

    return -1;
  }

  function collapseAutoExpandedSearchGroups(exceptKey = '') {
    let changed = false;
    for (const key of Array.from(autoExpandedSearchGroups)) {
      if (key === exceptKey) {
        continue;
      }
      autoExpandedSearchGroups.delete(key);
      if (expandedMergeGroups.delete(key)) {
        changed = true;
      }
    }
    if (changed) {
      invalidateLogDisplayItems();
    }
    return changed;
  }

  function restorePendingScroll() {
    if (pendingRestoreLineNo === null || !rows.length) return false;

    const targetLineNo = pendingRestoreLineNo;
    pendingRestoreLineNo = null;
    const items = currentLogDisplayItems();
    let index = items.findIndex((item) => lastLineNoForDisplayItem(item) >= targetLineNo);
    if (index < 0) {
      index = items.length - 1;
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
      updateSearchCounter();
      jsonFragments.clear();
      if (readerMode === 'table') {
        renderTable();
        return;
      }

      if (wrapLines) {
        const displayItems = currentLogDisplayItems();
        const total = displayItems.length + (truncationNotice ? 1 : 0);
        spacer.style.height = '0px';
        rowsEl.style.transform = 'none';
        if (!scanning && total === 0) {
          rowsEl.innerHTML = '<div class="empty">' + escapeHtml(emptyMessage) + '</div>';
          return;
        }
        rowsEl.innerHTML = renderRows(displayItems, 0, total);
        return;
      }

      const displayItems = currentLogDisplayItems();
      const total = displayItems.length + (truncationNotice ? 1 : 0);
      spacer.style.height = (total * rowHeight) + 'px';
      const scrollTop = viewport.scrollTop;
      const height = viewport.clientHeight;
      const start = Math.max(0, Math.floor(scrollTop / rowHeight) - 10);
      const end = Math.min(total, Math.ceil((scrollTop + height) / rowHeight) + 10);
      rowsEl.style.transform = 'translateY(' + (start * rowHeight) + 'px)';

      if (!scanning && total === 0) {
        rowsEl.innerHTML = '<div class="empty">' + escapeHtml(emptyMessage) + '</div>';
        return;
      }

      rowsEl.innerHTML = renderRows(displayItems, start, end);
    });
  }

  function renderTable() {
    const dataTotal = tableRows.length + (tableColumnCount ? 1 : 0);
    const total = dataTotal + (truncationNotice ? 1 : 0);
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
    const dataTotal = tableRows.length + (tableColumnCount ? 1 : 0);
    for (let i = start; i < end; i += 1) {
      if (i >= dataTotal) {
        html.push(renderTruncationRow());
        continue;
      }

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
      const editable = toolMode === 'edit' ? ' contenteditable="true" spellcheck="false"' : '';
      for (let columnIndex = 0; columnIndex < tableColumnCount; columnIndex += 1) {
        cells.push('<div class="table-cell table-data-cell" data-table-row-index="' + rowIndex + '" data-column-index="' + columnIndex + '"' + editable + '>' +
          renderCell(row.cells[columnIndex] || '', rowIndex, 'cell:' + columnIndex) +
          '</div>');
      }
      html.push('<div class="table-row' + activeClass + '" data-table-row-index="' + rowIndex + '">' +
        '<div class="table-cell table-row-no">' + row.rowNo + '</div>' +
        cells.join('') +
        '</div>');
    }
    return html.join('');
  }

  function renderRows(displayItems, start, end) {
    const html = [];
    for (let i = start; i < end; i += 1) {
        if (i >= displayItems.length) {
          html.push(renderTruncationRow());
          continue;
        }

        const item = displayItems[i];
        html.push(item.type === 'row'
          ? renderLogRow(item.rowIndex)
          : item.type === 'xml'
            ? renderXmlRows(item)
            : renderMergedRows(item));
    }
    return html.join('');
  }

  function renderLogRow(rowIndex) {
    const row = rows[rowIndex];
    const mode = colorModeForLevel(row.level);
    const activeClass = rowIndex === activeSearchRowIndex() ? ' is-active-search' : '';
    const pinnedClass = isPinned(row.lineNo) ? ' is-pinned' : '';
    const editable = toolMode === 'edit' ? ' contenteditable="true" spellcheck="false"' : '';
    const message = displayMessageForRow(row);
    return '<div class="row level-' + escapeAttr(row.level) + ' tone-' + mode + activeClass + pinnedClass + '" data-row-index="' + rowIndex + '" data-line-no="' + row.lineNo + '">' +
      '<div class="line-no">' + row.lineNo + '</div>' +
      '<div class="time-cell">' + renderCell(row.timestamp || '', rowIndex, 'timestamp') + '</div>' +
      '<div class="level-cell">' + (row.level === 'UNKNOWN' ? '' : renderCell(row.level, rowIndex, 'level')) + '</div>' +
      '<div class="line-text" data-row-index="' + rowIndex + '"' + editable + '>' + renderCell(message, rowIndex, 'message') + '</div>' +
      '</div>';
  }

  function renderMergedRows(item) {
    const first = rows[item.startIndex];
    const activeClass = mergeContainsRowIndex(item, activeSearchRowIndex()) ? ' is-active-search' : '';
    const action = item.expanded ? '收起' : '展开';
    const sourceHtml = sourceInfoMode === 'show'
      ? '<span class="merge-chip-source">' + escapeHtml(item.suffix) + '</span>'
      : '';
    return '<div class="row merged-row' + activeClass + '" data-merge-key="' + escapeHtml(item.key) + '" data-line-no="' + first.lineNo + '">' +
      '<div class="line-no">' + first.lineNo + '-' + rows[item.endIndex].lineNo + '</div>' +
      '<div class="time-cell">' + renderCell(first.timestamp || '', item.startIndex, 'timestamp') + '</div>' +
      '<div class="level-cell">' + (first.level === 'UNKNOWN' ? '' : renderCell(first.level, item.startIndex, 'level')) + '</div>' +
      '<div class="line-text">' +
      '<button class="merge-fragment" data-merge-key="' + escapeHtml(item.key) + '" title="' + action + '连续同来源日志">' +
      '<span class="merge-chip-count">' + action + ' ' + item.count + ' 条</span>' +
      sourceHtml +
      '</button>' +
      '</div>' +
      '</div>';
  }

  function renderXmlRows(item) {
    const first = rows[item.startIndex];
    const activeClass = mergeContainsRowIndex(item, activeSearchRowIndex()) ? ' is-active-search' : '';
    const action = item.expanded ? '收起' : '展开';
    const source = item.suffix || first.message.slice(0, 140);
    const sourceHtml = sourceInfoMode === 'show'
      ? '<span class="merge-chip-source">' + escapeHtml(source) + '</span>'
      : '';
    return '<div class="row merged-row' + activeClass + '" data-xml-key="' + escapeHtml(item.key) + '" data-line-no="' + first.lineNo + '">' +
      '<div class="line-no">' + first.lineNo + '-' + rows[item.endIndex].lineNo + '</div>' +
      '<div class="time-cell">' + renderCell(first.timestamp || '', item.startIndex, 'timestamp') + '</div>' +
      '<div class="level-cell">' + (first.level === 'UNKNOWN' ? '' : renderCell(first.level, item.startIndex, 'level')) + '</div>' +
      '<div class="line-text">' +
      '<button class="merge-fragment" data-xml-key="' + escapeHtml(item.key) + '" title="' + action + ' XML 内容">' +
      '<span class="merge-chip-count">' + action + ' XML ' + item.count + ' 行</span>' +
      sourceHtml +
      '</button>' +
      '</div>' +
      '</div>';
  }

  function buildLogDisplayItems() {
    const threshold = effectiveMergeSameSourceThreshold();
    const items = [];
    let rowIndex = 0;
    while (rowIndex < rows.length) {
      const xmlBlock = findXmlBlock(rowIndex);
      if (xmlBlock && !hasPinnedRowsInRange(xmlBlock.startIndex, xmlBlock.endIndex)) {
        const expanded = expandedMergeGroups.has(xmlBlock.key);
        items.push({ ...xmlBlock, type: 'xml', expanded });
        if (expanded) {
          for (let index = xmlBlock.startIndex; index <= xmlBlock.endIndex; index += 1) {
            items.push({ type: 'row', rowIndex: index });
          }
        }
        rowIndex = xmlBlock.endIndex + 1;
        continue;
      }

      if (!threshold) {
        items.push({ type: 'row', rowIndex });
        rowIndex += 1;
        continue;
      }

      const suffix = sourceSuffixForRow(rows[rowIndex]);
      if (!suffix || isPinned(rows[rowIndex].lineNo)) {
        items.push({ type: 'row', rowIndex });
        rowIndex += 1;
        continue;
      }

      let endIndex = rowIndex + 1;
      while (
        endIndex < rows.length
        && areOriginalNeighborRows(rows[endIndex - 1], rows[endIndex])
        && sourceSuffixForRow(rows[endIndex]) === suffix
        && !isPinned(rows[endIndex].lineNo)
      ) {
        endIndex += 1;
      }

      const count = endIndex - rowIndex;
      if (count >= threshold) {
        const key = rows[rowIndex].lineNo + '-' + rows[endIndex - 1].lineNo;
        const expanded = expandedMergeGroups.has(key);
        items.push({
          type: 'merge',
          key,
          suffix,
          startIndex: rowIndex,
          endIndex: endIndex - 1,
          count,
          expanded,
        });
        if (expanded) {
          for (let index = rowIndex; index < endIndex; index += 1) {
            items.push({ type: 'row', rowIndex: index });
          }
        }
      } else {
        for (let index = rowIndex; index < endIndex; index += 1) {
          items.push({ type: 'row', rowIndex: index });
        }
      }

      rowIndex = endIndex;
    }

    return items;
  }

  function effectiveMergeSameSourceThreshold() {
    return mergeSameSourceThreshold > 0 ? mergeSameSourceThreshold : 0;
  }

  function sourceSuffixForRow(row) {
    return sourceMarkerForText(row.message || row.text || '');
  }

  function sourceSuffixForText(text) {
    return sourceMarkerForText(text || '');
  }

  function sourceInfoForRow(row) {
    return sourceMarkerForText(row?.message || row?.text || '');
  }

  function displayMessageForRow(row) {
    const message = row?.message || '';
    return sourceInfoMode === 'hide' ? stripSourceMarkerFromText(message) : message;
  }

  function stripSourceMarkerFromText(text) {
    return String(text || '')
      .replace(/^\\s*\\([^()]*?:\\d+(?:\\s+[^()]*)?\\)\\s*/, '')
      .replace(/\\s*\\([^()]*?:\\d+(?:\\s+[^()]*)?\\)\\s*$/, '');
  }

  function mergeEditedDisplayMessage(row, displayMessage) {
    if (sourceInfoMode !== 'hide') {
      return displayMessage;
    }

    const original = row?.message || '';
    const source = sourceMarkerForText(original);
    if (!source) {
      return displayMessage;
    }

    if (/^\\s*\\([^()]*?:\\d+(?:\\s+[^()]*)?\\)/.test(original)) {
      return displayMessage ? source + ' ' + displayMessage : source;
    }
    return displayMessage ? displayMessage + ' ' + source : source;
  }

  function sourceMarkerForText(text) {
    const value = String(text || '');
    const suffix = /\\([^()]*?:\\d+(?:\\s+[^()]*)?\\)\\s*$/.exec(value);
    if (suffix) {
      return suffix[0].trim();
    }

    const prefix = /^\\s*(\\([^()]*?:\\d+(?:\\s+[^()]*)?\\))/.exec(value);
    return prefix ? prefix[1].trim() : '';
  }

  function findXmlBlock(rowIndex) {
    const row = rows[rowIndex];
    if (!row || !isXmlLikeMessage(row.message)) {
      return undefined;
    }

    let endIndex = rowIndex;
    let sawContinuation = false;
    let sawClosingTag = hasXmlClosingTag(row.message);
    while (endIndex + 1 < rows.length) {
      const next = rows[endIndex + 1];
      if (!areOriginalNeighborRows(rows[endIndex], next)) {
        break;
      }

      const message = next.message || '';
      if (isSourceOnlyMessage(message) && (sawContinuation || sawClosingTag)) {
        endIndex += 1;
        break;
      }
      if (!isXmlContinuationMessage(message)) {
        break;
      }

      sawContinuation = true;
      sawClosingTag = sawClosingTag || hasXmlClosingTag(message);
      endIndex += 1;
      if (sawClosingTag && sourceSuffixForText(message)) {
        break;
      }
    }

    if (endIndex === rowIndex && !sawClosingTag) {
      return undefined;
    }

    const suffix = sourceSuffixForRow(rows[endIndex]);
    const key = 'xml-' + rows[rowIndex].lineNo + '-' + rows[endIndex].lineNo;
    return {
      key,
      suffix,
      startIndex: rowIndex,
      endIndex,
      count: endIndex - rowIndex + 1,
    };
  }

  function areOriginalNeighborRows(previous, next) {
    return previous && next && next.lineNo === previous.lineNo + 1;
  }

  function isXmlLikeMessage(message) {
    return /<\\/?[A-Za-z_][\\w:.-]*(?:\\s|>|\\/>)/.test(message || '');
  }

  function isXmlContinuationMessage(message) {
    const trimmed = String(message || '').trim();
    return isXmlLikeMessage(trimmed) || /^<\\?xml\\b/.test(trimmed) || /^<!--/.test(trimmed);
  }

  function hasXmlClosingTag(message) {
    return /<\\/[A-Za-z_][\\w:.-]*>\\s*(?:\\([^()]*?:\\d+\\))?\\s*$/.test(message || '');
  }

  function isSourceOnlyMessage(message) {
    return /^\\s*\\([^()]*?:\\d+\\)\\s*$/.test(message || '');
  }

  function hasPinnedRowsInRange(startIndex, endIndex) {
    for (let index = startIndex; index <= endIndex; index += 1) {
      if (isPinned(rows[index].lineNo)) {
        return true;
      }
    }
    return false;
  }

  function toggleMergedGroup(key) {
    autoExpandedSearchGroups.delete(key);
    if (expandedMergeGroups.has(key)) {
      expandedMergeGroups.delete(key);
    } else {
      expandedMergeGroups.add(key);
    }
    invalidateLogDisplayItems();
    render();
  }

  function mergeContainsRowIndex(item, rowIndex) {
    return rowIndex >= item.startIndex && rowIndex <= item.endIndex;
  }

  function lineNoForDisplayItem(item) {
    if (!item) return null;
    return item.type === 'merge' || item.type === 'xml'
      ? rows[item.startIndex]?.lineNo ?? null
      : rows[item.rowIndex]?.lineNo ?? null;
  }

  function lastLineNoForDisplayItem(item) {
    if (!item) return -1;
    return item.type === 'merge' || item.type === 'xml'
      ? rows[item.endIndex]?.lineNo ?? -1
      : rows[item.rowIndex]?.lineNo ?? -1;
  }

  function displayIndexForLineNo(lineNo) {
    const items = currentLogDisplayItems();
    return items.findIndex((item) => {
      if (item.type === 'merge' || item.type === 'xml') {
        return rows[item.startIndex].lineNo <= lineNo && rows[item.endIndex].lineNo >= lineNo;
      }
      return rows[item.rowIndex].lineNo === lineNo;
    });
  }

  function displayIndexForLogRow(rowIndex) {
    const items = currentLogDisplayItems();
    return Math.max(0, items.findIndex((item) => (
      item.type === 'merge' || item.type === 'xml'
        ? mergeContainsRowIndex(item, rowIndex)
        : item.rowIndex === rowIndex
    )));
  }

  function foldedItemForRowIndex(rowIndex) {
    return currentLogDisplayItems().find((item) => (
      (item.type === 'merge' || item.type === 'xml') && mergeContainsRowIndex(item, rowIndex)
    ));
  }

  function setSummary(text) {
    scanStatus.innerHTML = text || '';
    scanStatus.hidden = !text;
  }

  function renderScanProgress(message) {
    const parts = [
      '正在扫描',
      '已扫描 <strong>' + formatInteger(message.scanned || 0) + '</strong> 行',
      '匹配 <strong>' + formatInteger(message.matched || 0) + '</strong> 行',
      '已显示 <strong>' + formatInteger(message.displayed || 0) + '</strong> 行',
    ];
    if (message.fileSize > 0) {
      const percent = Math.min(100, Math.max(0, (message.bytesRead || 0) / message.fileSize * 100));
      parts.push(formatBytes(message.bytesRead || 0) + ' / ' + formatBytes(message.fileSize) + ' (' + percent.toFixed(1) + '%)');
    }
    setSummary(parts.join('，'));
  }

  function isViewportNearBottom() {
    return viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= rowHeight + 2;
  }

  function scrollToBottomAfterRender() {
    requestAnimationFrame(() => {
      viewport.scrollTop = viewport.scrollHeight;
      render();
    });
  }

  function renderTruncationRow() {
    return '<div class="truncation-row">' + escapeHtml(truncationNotice) + '</div>';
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
    const text = String(value);
    if (field === 'message' && toolMode !== 'edit') {
      return renderMessageCell(text, rowIndex, field);
    }

    return renderSearchableText(text, rowIndex, field);
  }

  function renderMessageCell(text, rowIndex, field) {
    const fragments = findJsonFragments(text);
    if (!fragments.length) {
      return renderSearchableText(text, rowIndex, field);
    }

    const html = [];
    let cursor = 0;
    for (const fragment of fragments) {
      html.push(renderSearchableText(text.slice(cursor, fragment.start), rowIndex, field, cursor));
      html.push(fragment.kind === 'timestamp'
        ? renderTimestampFragment(fragment)
        : renderJsonFragment(fragment, rowIndex, field));
      cursor = fragment.end;
    }
    html.push(renderSearchableText(text.slice(cursor), rowIndex, field, cursor));
    return html.join('');
  }

  function renderJsonFragment(fragment, rowIndex, field) {
    const id = 'json-' + rowIndex + '-' + fragment.start;
    jsonFragments.set(id, fragment);

    const active = isActiveJsonSearchInsideRange(rowIndex, field, fragment.start, fragment.end);
    const hasSearch = active || hasJsonSearchInsideRange(rowIndex, field, fragment.start, fragment.end);
    const searchClass = active ? ' is-active-json-search' : hasSearch ? ' has-json-search' : '';
    const openClass = id === activeJsonFragmentId ? ' is-open-json' : '';

    return '<button class="json-fragment' + searchClass + openClass + '" data-json-id="' + escapeAttr(id) + '" title="查看格式化 JSON">' +
      '<span class="json-chip-label">JSON</span>' +
      '<span class="json-chip-preview">' + escapeHtml(fragment.preview) + '</span>' +
      '</button>';
  }

  function renderTimestampFragment(fragment) {
    return '<span class="timestamp-fragment" title="' + escapeHtml(fragment.raw) + '">' +
      escapeHtml(fragment.formatted) +
      '</span>';
  }

  function renderSearchableText(value, rowIndex, field, baseOffset = 0) {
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
      const absoluteStart = baseOffset + index;
      const absoluteEnd = absoluteStart + searchNeedle.length;
      const hitClass = isActiveSearchRange(rowIndex, field, absoluteStart, absoluteEnd) ? 'current-search-hit' : 'search-hit';
      const end = index + searchNeedle.length;
      parts.push('<span class="' + hitClass + '">' + escapeHtml(text.slice(index, end)) + '</span>');
      cursor = end;
      index = lowerText.indexOf(lowerNeedle, cursor);
    }

    parts.push(escapeHtml(text.slice(cursor)));
    return parts.join('');
  }

  function findJsonFragments(text) {
    const fragments = [];
    let index = 0;
    while (index < text.length) {
      const character = text[index];
      if (character !== '{' && character !== '[') {
        index += 1;
        continue;
      }

      const raw = extractBalancedJsonText(text, index);
      if (!raw) {
        index += 1;
        continue;
      }

      try {
        const value = JSON.parse(raw);
        const timestampMs = jsonArrayTimestampMs(value);
        if (timestampMs !== undefined) {
          fragments.push({
            kind: 'timestamp',
            start: index,
            end: index + raw.length,
            raw,
            formatted: formatLocalTimestamp(timestampMs),
          });
          index += raw.length;
          continue;
        }

        fragments.push({
          kind: 'json',
          start: index,
          end: index + raw.length,
          raw,
          pretty: JSON.stringify(value, null, 2),
          preview: describeJsonValue(value),
        });
        index += raw.length;
      } catch (_error) {
        index += 1;
      }
    }

    return fragments;
  }

  function jsonArrayTimestampMs(value) {
    if (!Array.isArray(value) || value.length !== 1) {
      return undefined;
    }

    return parseUnixTimestampMs(String(value[0]));
  }

  function extractBalancedJsonText(source, startIndex) {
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
        } else if (character === '\\\\') {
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

  function describeJsonValue(value) {
    if (Array.isArray(value)) {
      return '数组 ' + value.length + ' 项';
    }
    if (value && typeof value === 'object') {
      const keys = Object.keys(value);
      if (!keys.length) {
        return '对象';
      }
      const preview = keys.slice(0, 4).join(', ');
      return keys.length > 4 ? preview + ', ...' : preview;
    }
    return String(value);
  }

  function parseUnixTimestampMs(value) {
    if (!/^\\d{10}(?:\\.\\d{1,9})?$/.test(value)) {
      return undefined;
    }

    const seconds = Number(value);
    if (!Number.isFinite(seconds)) {
      return undefined;
    }

    return Math.trunc(seconds * 1000);
  }

  function formatLocalTimestamp(timestampMs) {
    const date = new Date(timestampMs);
    if (Number.isNaN(date.getTime())) {
      return '';
    }

    const pad = (value, size = 2) => String(value).padStart(size, '0');
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' +
      pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds()) + '.' + pad(date.getMilliseconds(), 3);
  }

  function hasSearchInsideRange(rowIndex, field, start, end) {
    return searchMatches.some((match) => match.rowIndex === rowIndex
      && match.field === field
      && match.start >= start
      && match.end <= end);
  }

  function isActiveSearchInsideRange(rowIndex, field, start, end) {
    const match = searchMatches[activeSearchMatch];
    return Boolean(match
      && match.rowIndex === rowIndex
      && match.field === field
      && match.start >= start
      && match.end <= end);
  }

  function hasJsonSearchInsideRange(rowIndex, field, start, end) {
    return searchMatches.some((match) => isJsonSearchMatchInsideRange(match, rowIndex, field, start, end));
  }

  function isActiveJsonSearchInsideRange(rowIndex, field, start, end) {
    return isJsonSearchMatchInsideRange(searchMatches[activeSearchMatch], rowIndex, field, start, end);
  }

  function isJsonSearchMatchInsideRange(match, rowIndex, field, start, end) {
    if (!match || match.rowIndex !== rowIndex) {
      return false;
    }
    if (match.field === '__json__') {
      return match.start === start && match.end === end;
    }
    return match.field === field && match.start >= start && match.end <= end;
  }

  function openJsonDialog(id) {
    const fragment = jsonFragments.get(id);
    if (!fragment) return;

    autoOpenedJsonFragmentId = '';
    activeJsonFragmentId = id;
    currentJsonSearchOrdinal = -1;
    currentJsonDialogText = fragment.pretty || fragment.raw || '';
    showJsonView();
    updateActiveJsonHighlight();
  }

  function showJsonView() {
    closeRowContextMenu();
    if (jsonViewMode === 'side') {
      jsonDialogBackdrop.hidden = true;
      jsonDialogContent.innerHTML = '';
      applyJsonSideWidth();
      renderJsonContent(jsonSideContent, currentJsonDialogText, currentJsonSearchOrdinal);
      jsonSidePanel.hidden = false;
      return;
    }

    jsonSidePanel.hidden = true;
    jsonSideContent.innerHTML = '';
    renderJsonContent(jsonDialogContent, currentJsonDialogText, currentJsonSearchOrdinal);
    jsonDialogBackdrop.hidden = false;
  }

  function closeJsonDialog() {
    jsonDialogBackdrop.hidden = true;
    currentJsonDialogText = '';
    activeJsonFragmentId = '';
    autoOpenedJsonFragmentId = '';
    currentJsonSearchOrdinal = -1;
    jsonDialogContent.innerHTML = '';
    updateActiveJsonHighlight();
  }

  function closeJsonSidePanel() {
    jsonSidePanel.hidden = true;
    currentJsonDialogText = '';
    activeJsonFragmentId = '';
    autoOpenedJsonFragmentId = '';
    currentJsonSearchOrdinal = -1;
    jsonSideContent.innerHTML = '';
    updateActiveJsonHighlight();
  }

  function updateActiveJsonHighlight() {
    rowsEl.querySelectorAll('.json-fragment.is-open-json').forEach((button) => {
      button.classList.remove('is-open-json');
    });

    if (!activeJsonFragmentId) return;

    const activeButton = rowsEl.querySelector('.json-fragment[data-json-id="' + activeJsonFragmentId + '"]');
    if (activeButton) {
      activeButton.classList.add('is-open-json');
    }
  }

  function startJsonSideResize(event) {
    if (event.button !== 0) return;

    event.preventDefault();
    closeRowContextMenu();
    jsonSideResizeState = {
      startX: event.clientX,
      startWidth: jsonSidePanel.getBoundingClientRect().width || jsonSideWidth,
    };
    document.body.classList.add('is-resizing-json-side');
    try {
      jsonSideResizeHandle.setPointerCapture(event.pointerId);
    } catch (_error) {
    }
  }

  function resizeJsonSide(event) {
    if (!jsonSideResizeState) return;

    jsonSideWidth = clampJsonSideWidth(jsonSideResizeState.startWidth + jsonSideResizeState.startX - event.clientX);
    applyJsonSideWidth();
    event.preventDefault();
  }

  function stopJsonSideResize(event) {
    if (!jsonSideResizeState) return;

    jsonSideResizeState = null;
    document.body.classList.remove('is-resizing-json-side');
    persistState();
    try {
      jsonSideResizeHandle.releasePointerCapture(event.pointerId);
    } catch (_error) {
    }
  }

  function copyCurrentJson() {
    if (currentJsonDialogText) {
      vscode.postMessage({ type: 'copyText', text: currentJsonDialogText });
    }
  }

  function renderJsonContent(target, text, activeOrdinal = -1) {
    target.innerHTML = renderJsonHighlightedText(text, activeOrdinal);
    if (activeOrdinal >= 0) {
      requestAnimationFrame(() => {
        target.querySelector('.current-search-hit')?.scrollIntoView({ block: 'center', inline: 'nearest' });
      });
    }
  }

  function renderJsonHighlightedText(text, activeOrdinal = -1) {
    if (!searchNeedle) {
      return escapeHtml(text);
    }

    const source = String(text || '');
    const lowerSource = source.toLowerCase();
    const lowerNeedle = searchNeedle.toLowerCase();
    const parts = [];
    let cursor = 0;
    let ordinal = 0;
    let index = lowerSource.indexOf(lowerNeedle);
    while (index >= 0) {
      parts.push(escapeHtml(source.slice(cursor, index)));
      const end = index + searchNeedle.length;
      const hitClass = ordinal === activeOrdinal ? 'current-search-hit' : 'search-hit';
      parts.push('<span class="' + hitClass + '">' + escapeHtml(source.slice(index, end)) + '</span>');
      cursor = end;
      ordinal += 1;
      index = lowerSource.indexOf(lowerNeedle, cursor);
    }

    parts.push(escapeHtml(source.slice(cursor)));
    return parts.join('');
  }

  function formatInteger(value) {
    return String(Math.max(0, Math.floor(Number(value) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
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
      openFileButton.textContent = '打开文件';
      openFileButton.title = '打开文件';
      return;
    }

    openFileButton.textContent = basename(activeFilePath);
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
  searchSelectionAction.addEventListener('click', () => {
    searchSelectedText();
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
  rowsEl.addEventListener('click', (event) => {
    const xmlButton = event.target.closest('.merge-fragment[data-xml-key]');
    if (xmlButton) {
      event.preventDefault();
      event.stopPropagation();
      toggleMergedGroup(xmlButton.dataset.xmlKey);
      return;
    }

    const mergeButton = event.target.closest('.merge-fragment[data-merge-key]');
    if (mergeButton) {
      event.preventDefault();
      event.stopPropagation();
      toggleMergedGroup(mergeButton.dataset.mergeKey);
      return;
    }

    const button = event.target.closest('.json-fragment[data-json-id]');
    if (!button) return;

    event.preventDefault();
    event.stopPropagation();
    openJsonDialog(button.dataset.jsonId);
  });
  window.addEventListener('click', (event) => {
    if (rowContextMenu.hidden || rowContextMenu.contains(event.target)) return;
    closeRowContextMenu();
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeRowContextMenu();
      if (!jsonDialogBackdrop.hidden) {
        closeJsonDialog();
      }
      if (!jsonSidePanel.hidden) {
        closeJsonSidePanel();
      }
    }
  });
  settingsClose.addEventListener('click', closeSettings);
  settingsBackdrop.addEventListener('click', (event) => {
    if (event.target === settingsBackdrop) closeSettings();
  });
  jsonDialogClose.addEventListener('click', closeJsonDialog);
  jsonCopyAction.addEventListener('click', copyCurrentJson);
  jsonDialogBackdrop.addEventListener('click', (event) => {
    if (event.target === jsonDialogBackdrop) closeJsonDialog();
  });
  jsonSideClose.addEventListener('click', closeJsonSidePanel);
  jsonSideCopyAction.addEventListener('click', copyCurrentJson);
  jsonSideResizeHandle.addEventListener('pointerdown', startJsonSideResize);
  window.addEventListener('pointermove', resizeJsonSide);
  window.addEventListener('pointerup', stopJsonSideResize);
  window.addEventListener('pointercancel', stopJsonSideResize);
  window.addEventListener('resize', applyJsonSideWidth);
  colorSettings.addEventListener('input', (event) => {
    if (event.target.id === 'fontSizeRange' || event.target.id === 'fontSizeNumber') {
      setLogFontSize(event.target.value);
    }
    if (event.target.id === 'mergeSameSourceThreshold') {
      setMergeSameSourceThreshold(event.target.value);
    }
  });
  colorSettings.addEventListener('click', (event) => {
    const modeButton = event.target.closest('button[data-tool-mode]');
    if (modeButton) {
      setToolMode(modeButton.dataset.toolMode);
      return;
    }

    const jsonViewButton = event.target.closest('button[data-json-view-mode]');
    if (jsonViewButton) {
      setJsonViewMode(jsonViewButton.dataset.jsonViewMode);
      return;
    }

    const foldedSearchButton = event.target.closest('button[data-folded-search-mode]');
    if (foldedSearchButton) {
      setFoldedSearchMode(foldedSearchButton.dataset.foldedSearchMode);
      return;
    }

    const sourceInfoButton = event.target.closest('button[data-source-info-mode]');
    if (sourceInfoButton) {
      setSourceInfoMode(sourceInfoButton.dataset.sourceInfoMode);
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
    const tableCell = event.target.closest('.table-data-cell[data-table-row-index][data-column-index]');
    if (tableCell && toolMode === 'edit') {
      const row = tableRows[Number(tableCell.dataset.tableRowIndex)];
      const columnIndex = Number(tableCell.dataset.columnIndex);
      if (!row || !Number.isInteger(columnIndex) || columnIndex < 0) return;

      row.cells[columnIndex] = tableCell.textContent || '';
      updateTableColumnWidths(row.cells);
      if (searchNeedle) {
        rebuildSearchMatches();
        activeSearchMatch = searchMatches.length ? Math.min(Math.max(activeSearchMatch, 0), searchMatches.length - 1) : -1;
        updateSearchCounter();
      }
      return;
    }

    const cell = event.target.closest('.line-text[data-row-index]');
    if (!cell || toolMode !== 'edit') return;

    const row = rows[Number(cell.dataset.rowIndex)];
    if (!row) return;

    row.message = mergeEditedDisplayMessage(row, cell.textContent || '');
    row.text = row.timestamp && row.level !== 'UNKNOWN'
      ? '[' + row.timestamp + ']-[' + row.level + '] ' + row.message
      : row.message;
    invalidateLogDisplayItems();
    if (searchNeedle) {
      rebuildSearchMatches();
      activeSearchMatch = searchMatches.length ? Math.min(Math.max(activeSearchMatch, 0), searchMatches.length - 1) : -1;
      updateSearchCounter();
    }
  });
  startTime.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') requestFilter();
  });
  endTime.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') requestFilter();
  });
  enableHorizontalTagScroll(tagList);
  enableHorizontalTagScroll(modeControls, isValidModeControlDragTarget);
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
      setSummary('');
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
      const wasNearBottom = isViewportNearBottom();
      truncationNotice = message.truncated ? '已截断：仅显示前 ' + message.displayed + ' 行。可以调高 reader.maxRows 后重新打开。' : '';
      setSummary(truncationNotice ? escapeHtml(truncationNotice) : '');
      if (searchNeedle) {
        rebuildSearchMatches();
        if (searchMatches.length && activeSearchMatch < 0) {
          activeSearchMatch = 0;
          jumpToActiveSearch();
          return;
        }
      }
      render();
      if (message.truncated && wasNearBottom) {
        scrollToBottomAfterRender();
      }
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
    if (message.type === 'scanProgress') {
      renderScanProgress(message);
    }
    if (message.type === 'rows') {
      rows.push(...message.rows);
      invalidateLogDisplayItems();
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
      const wasNearBottom = isViewportNearBottom();
      if (!timeValuesHydrated) {
        if (message.minTime) startTime.value = message.minTime;
        if (message.maxTime) endTime.value = message.maxTime;
        timeValuesHydrated = true;
      }
      truncationNotice = message.truncated ? '已截断：仅显示前 ' + message.displayed + ' 行。可以使用时间筛选进行大致定位，也可以调高 reader.maxRows 后重新打开。' : '';
      setSummary(truncationNotice ? escapeHtml(truncationNotice) : '');
      if (restorePendingScroll()) {
        if (message.truncated && wasNearBottom) {
          scrollToBottomAfterRender();
        }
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
      if (message.truncated && wasNearBottom) {
        scrollToBottomAfterRender();
      }
    }
    if (message.type === 'scanFailed') {
      scanning = false;
      setSummary('读取失败：' + escapeHtml(message.message));
      render();
    }
    if (message.type === 'pasteText') {
      pasteIntoContextRow(message.text || '');
    }
    if (message.type === 'readerSettings') {
      applyReaderSettings(message.settings);
    }
  });

  setActiveFilePath('');
  applyJsonSideWidth();
  applyLogFontSize();
  applyToolModeClass();
  updateSearchCounter();
  viewport.classList.toggle('wrap-lines', wrapLines);
  setTagsCollapsed(tagsCollapsed);
  renderTags();
  renderPins();
  vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`;
}

function escapeScriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/[<>&]/g, (character) => {
    if (character === '<') return '\\u003c';
    if (character === '>') return '\\u003e';
    return '\\u0026';
  });
}
