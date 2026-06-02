import {
  BadRequestException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { parse } from 'csv-parse';
import { PrismaService } from '../../prisma/prisma.service';

export type CsvDataType = 'knowledge' | 'playbooks' | 'sessions';

export interface CsvImportResult {
  exportId: string;
  type: CsvDataType;
  totalItems: number;
  status: 'completed';
}

type CsvRecord = Record<string, string>;

@Injectable()
export class CsvImportService {
  private readonly logger = new Logger(CsvImportService.name);

  constructor(private readonly prisma: PrismaService) {}

  async importFromBuffer(
    buffer: Buffer,
    type: string,
  ): Promise<CsvImportResult> {
    if (!['knowledge', 'playbooks', 'sessions'].includes(type)) {
      throw new BadRequestException(
        `Invalid type: "${type}". Must be one of: knowledge, playbooks, sessions`,
      );
    }
    const csvType = type as CsvDataType;

    let records: CsvRecord[];
    try {
      records = await this.parseCsv(buffer);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new UnprocessableEntityException(`CSV parse error: ${msg}`);
    }

    // Export レコードを作成 (sourceEnv = "csv")
    const exportRecord = await this.prisma.export.create({
      data: {
        sourceEnv: 'csv',
        exportTypes: JSON.stringify([csvType]),
        status: 'completed',
        totalItems: records.length,
      },
    });

    const exportId = exportRecord.id;

    switch (csvType) {
      case 'knowledge':
        await this.importKnowledge(exportId, records);
        break;
      case 'playbooks':
        await this.importPlaybooks(exportId, records);
        break;
      case 'sessions':
        await this.importSessions(exportId, records);
        break;
    }

    this.logger.log(
      `CSV import completed: exportId=${exportId}, type=${csvType}, rows=${records.length}`,
    );

    return { exportId, type: csvType, totalItems: records.length, status: 'completed' };
  }

  private parseCsv(buffer: Buffer): Promise<CsvRecord[]> {
    // BOM を除去
    let content = buffer;
    if (content[0] === 0xef && content[1] === 0xbb && content[2] === 0xbf) {
      content = content.slice(3);
    }

    return new Promise<CsvRecord[]>((resolve, reject) => {
      parse(
        content,
        {
          columns: true,        // 1行目をヘッダーとして使用
          skip_empty_lines: true,
          trim: true,
          relax_column_count: true,
          relax_quotes: true,
        },
        (err, records: CsvRecord[]) => {
          if (err) { reject(err); return; }
          resolve(records);
        },
      );
    });
  }

  private async importKnowledge(
    exportId: string,
    records: CsvRecord[],
  ): Promise<void> {
    if (records.length === 0) return;

    await this.prisma.knowledge.createMany({
      data: records.map((r) => ({
        exportId,
        devinId: r['id'] ?? '',
        title: r['name'] ?? '',
        content: r['body'] ?? '',
        metadata: JSON.stringify(r),
      })),
    });
  }

  private async importPlaybooks(
    exportId: string,
    records: CsvRecord[],
  ): Promise<void> {
    if (records.length === 0) return;

    await this.prisma.playbook.createMany({
      data: records.map((r) => ({
        exportId,
        devinId: r['playbook_id'] ?? '',
        name: r['title'] ?? '',
        description: '',
        content: r['body'] ?? '',
        metadata: JSON.stringify(r),
      })),
    });
  }

  private async importSessions(
    exportId: string,
    records: CsvRecord[],
  ): Promise<void> {
    if (records.length === 0) return;

    // sessions CSV は session_id ごとにまとめる (複数行/session)
    const sessionMap = new Map<string, CsvRecord>();
    for (const r of records) {
      const sid = r['session_id'] ?? '';
      if (!sessionMap.has(sid)) {
        sessionMap.set(sid, r);
      }
    }

    const uniqueSessions = [...sessionMap.values()];

    await this.prisma.session.createMany({
      data: uniqueSessions.map((r) => ({
        exportId,
        devinId: r['session_id'] ?? '',
        prompt: r['title'] ?? '',
        status: 'unknown',
        metadata: JSON.stringify(r),
      })),
    });
  }
}
