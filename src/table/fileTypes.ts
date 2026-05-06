import * as path from 'node:path';
import type { TableKind } from '../types';

export function detectTableKind(filePath: string): TableKind {
  const baseName = path.basename(filePath).toLowerCase();
  const extension = path.extname(baseName);
  if (extension === '.csv') return 'csv';
  if (extension === '.tsv') return 'tsv';
  if (extension === '.xlsx') return 'xlsx';
  if (extension === '.xls') return 'xls';
  return 'unknown';
}
