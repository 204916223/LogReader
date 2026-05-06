import { detectTableKind } from './table/fileTypes';
import type { ReaderMode } from './types';

export { detectTableKind } from './table/fileTypes';

export function detectReaderMode(filePath: string): ReaderMode {
  const tableKind = detectTableKind(filePath);
  if (tableKind !== 'unknown') {
    return 'table';
  }

  return 'log';
}
