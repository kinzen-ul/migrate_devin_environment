import * as fs from 'fs';
import { parse } from 'csv-parse/sync';
import {
  ImportType,
  ImportItem,
  KnowledgeImportItem,
  PlaybookImportItem,
  CsvReadResult,
} from './types';

const REQUIRED_COLUMNS: Record<ImportType, string[]> = {
  knowledge: ['name', 'body'],
  playbooks: ['title', 'body'],
};

export function readCsvFile(filePath: string, type: ImportType): CsvReadResult {
  const absolutePath = fs.realpathSync(filePath);
  let content = fs.readFileSync(absolutePath);

  // BOM 除去
  if (content[0] === 0xef && content[1] === 0xbb && content[2] === 0xbf) {
    content = content.slice(3);
  }

  const records: Record<string, string>[] = parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
    relax_quotes: true,
  });

  // カラムバリデーション
  if (records.length === 0) {
    throw new Error('CSV file is empty or has no data rows');
  }

  const headers = Object.keys(records[0]);
  const required = REQUIRED_COLUMNS[type];
  const missing = required.filter((col) => !headers.includes(col));
  if (missing.length > 0) {
    throw new Error(
      `Missing required columns for type "${type}": ${missing.join(', ')}\n` +
        `Found columns: ${headers.join(', ')}`,
    );
  }

  const items: ImportItem[] = [];
  const warnings: string[] = [];
  let skippedRows = 0;

  for (let i = 0; i < records.length; i++) {
    const row = records[i];
    const rowNum = i + 2; // +2 for 1-indexed + header row

    if (type === 'knowledge') {
      const name = row['name'] || '';
      const body = row['body'] || '';
      const trigger = row['trigger_description'] || row['trigger'] || '';

      if (!name.trim()) {
        warnings.push(`Row ${rowNum}: skipped (empty name)`);
        skippedRows++;
        continue;
      }
      if (!body.trim()) {
        warnings.push(`Row ${rowNum}: skipped (empty body) - "${name}"`);
        skippedRows++;
        continue;
      }

      items.push({ name, body, trigger } as KnowledgeImportItem);
    } else {
      const title = row['title'] || '';
      const body = row['body'] || '';

      if (!title.trim()) {
        warnings.push(`Row ${rowNum}: skipped (empty title)`);
        skippedRows++;
        continue;
      }
      if (!body.trim()) {
        warnings.push(`Row ${rowNum}: skipped (empty body) - "${title}"`);
        skippedRows++;
        continue;
      }

      items.push({ title, body } as PlaybookImportItem);
    }
  }

  return {
    items,
    totalRows: records.length,
    skippedRows,
    warnings,
  };
}
