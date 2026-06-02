import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DevinApiService, detectApiKeyType } from '../devin-api/devin-api.service';
import { DataType, StartExportDto } from './dto/start-export.dto';

export interface ExportStatus {
  id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  exportTypes: DataType[];
  totalItems: number;
  progress: number; // 0-100
  currentStep?: string;
  error?: string;
  createdAt: string;
  sourceEnv?: string;
}

interface ExportJobState extends ExportStatus {
  sourceApiKey?: string;
  sourceOrgId?: string;
}

@Injectable()
export class ExportService {
  private readonly logger = new Logger(ExportService.name);
  // in-memory job状態管理 (軽量化のためDBと分離)
  private readonly jobStatuses = new Map<string, ExportJobState>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly devinApi: DevinApiService,
  ) {}

  async startExport(dto: StartExportDto): Promise<ExportStatus> {
    const exportRecord = await this.prisma.export.create({
      data: {
        exportTypes: JSON.stringify(dto.types),
        status: 'pending',
      },
    });

    const status: ExportJobState = {
      id: exportRecord.id,
      status: 'pending',
      exportTypes: dto.types,
      totalItems: 0,
      progress: 0,
      createdAt: exportRecord.createdAt.toISOString(),
      sourceApiKey: dto.sourceApiKey,
      sourceOrgId: dto.sourceOrgId,
    };
    this.jobStatuses.set(exportRecord.id, status);

    // 非同期でエクスポート実行
    void this.executeExport(exportRecord.id, dto.types);

    return this.toPublicStatus(status);
  }

  private toPublicStatus(state: ExportJobState): ExportStatus {
    const { sourceApiKey: _key, sourceOrgId: _org, ...rest } = state;
    void _key; void _org;
    return rest;
  }

  private async executeExport(exportId: string, types: DataType[]) {
    // startExport が return status を完了させてから実行開始
    await new Promise<void>((resolve) => setImmediate(resolve));

    const status = this.jobStatuses.get(exportId)!;
    const apiKey = status.sourceApiKey;
    const orgId = status.sourceOrgId;
    const keyType = apiKey ? detectApiKeyType(apiKey) : 'v1';
    status.status = 'processing';
    status.progress = 5;

    await this.prisma.export.update({
      where: { id: exportId },
      data: { status: 'processing' },
    });

    try {
      const step = 100 / types.length;
      let currentProgress = 5;

      for (const type of types) {
        status.currentStep = `Fetching ${type}...`;
        this.logger.log(`Exporting ${type} for export ${exportId}`);

        switch (type) {
          case 'sessions': {
            if (keyType === 'v3' && apiKey && orgId) {
              // v3: GET /v3/organizations/{org_id}/sessions
              const sessions = await this.devinApi.v3GetOrgSessions(orgId, apiKey);
              await this.prisma.session.createMany({
                data: sessions.map((s) => ({
                  exportId,
                  devinId: s.session_id,
                  prompt: s.title ?? `Session ${s.session_id}`,
                  status: s.status,
                  metadata: JSON.stringify(s),
                })),
              });
              status.totalItems += sessions.length;
            } else {
              // v1: GET /v1/sessions → { sessions: [...] }
              const sessions = await this.devinApi.getAllSessions('source', apiKey);
              await this.prisma.session.createMany({
                data: sessions.map((s) => ({
                  exportId,
                  devinId: s.session_id,
                  prompt: s.title ?? `Session ${s.session_id}`,
                  status: s.status,
                  metadata: JSON.stringify(s),
                })),
              });
              status.totalItems += sessions.length;
            }
            break;
          }

          case 'knowledge': {
            if (keyType === 'v3' && apiKey) {
              // v3: org スコープ or enterprise スコープ
              const items = orgId
                ? await this.devinApi.v3GetOrgKnowledges(orgId, apiKey)
                : await this.devinApi.v3GetEnterpriseKnowledges(apiKey);
              await this.prisma.knowledge.createMany({
                data: items.map((k) => ({
                  exportId,
                  devinId: k.note_id,
                  title: k.name,
                  content: k.body,
                  metadata: JSON.stringify(k),
                })),
              });
              status.totalItems += items.length;
            } else {
              // v1: GET /v1/knowledge → { knowledge: [{ id, name, body }] }
              const items = await this.devinApi.getAllKnowledges('source', apiKey);
              await this.prisma.knowledge.createMany({
                data: items.map((k) => ({
                  exportId,
                  devinId: k.id,
                  title: k.name,
                  content: k.body,
                  metadata: JSON.stringify(k),
                })),
              });
              status.totalItems += items.length;
            }
            break;
          }

          case 'playbooks': {
            if (keyType === 'v3' && apiKey) {
              // v3: org スコープ or enterprise スコープ
              const items = orgId
                ? await this.devinApi.v3GetOrgPlaybooks(orgId, apiKey)
                : await this.devinApi.v3GetEnterprisePlaybooks(apiKey);
              await this.prisma.playbook.createMany({
                data: items.map((p) => ({
                  exportId,
                  devinId: p.playbook_id,
                  name: p.title,
                  description: '',
                  content: p.body,
                  metadata: JSON.stringify(p),
                })),
              });
              status.totalItems += items.length;
            } else {
              // v1: GET /v1/playbooks → [{ playbook_id, title, body }]
              const items = await this.devinApi.getAllPlaybooks('source', apiKey);
              await this.prisma.playbook.createMany({
                data: items.map((p) => ({
                  exportId,
                  devinId: p.playbook_id,
                  name: p.title,
                  description: '',
                  content: p.body,
                  metadata: JSON.stringify(p),
                })),
              });
              status.totalItems += items.length;
            }
            break;
          }

          case 'skills': {
            const items = await this.devinApi.getAllSkills('source', apiKey);
            await this.prisma.skill.createMany({
              data: items.map((sk) => ({
                exportId,
                devinId: sk.skill_id ?? sk.name,
                name: sk.name,
                description: sk.description ?? '',
                content: sk.content ?? '',
                metadata: JSON.stringify(sk),
              })),
            });
            status.totalItems += items.length;
            break;
          }
        }

        currentProgress = Math.min(currentProgress + step, 95);
        status.progress = Math.floor(currentProgress);
      }

      status.status = 'completed';
      status.progress = 100;
      status.currentStep = 'Completed';

      await this.prisma.export.update({
        where: { id: exportId },
        data: { status: 'completed', totalItems: status.totalItems },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Export ${exportId} failed: ${message}`);
      status.status = 'failed';
      status.error = message;

      await this.prisma.export.update({
        where: { id: exportId },
        data: { status: 'failed' },
      });
    }
  }

  getExportStatus(id: string): ExportStatus {
    const status = this.jobStatuses.get(id);
    if (!status) {
      throw new NotFoundException(`Export job not found: ${id}`);
    }
    return this.toPublicStatus(status);
  }

  async listExports(): Promise<ExportStatus[]> {
    const exports = await this.prisma.export.findMany({
      orderBy: { createdAt: 'desc' },
    });

    return exports.map((e) => {
      const inMemory = this.jobStatuses.get(e.id);
      if (inMemory) return this.toPublicStatus(inMemory);

      // DBから復元 (サーバー再起動後など)
      return {
        id: e.id,
        status: e.status as ExportStatus['status'],
        exportTypes: JSON.parse(e.exportTypes) as DataType[],
        totalItems: e.totalItems,
        progress: e.status === 'completed' ? 100 : 0,
        createdAt: e.createdAt.toISOString(),
        sourceEnv: (e as { sourceEnv?: string }).sourceEnv,
      };
    });
  }

  async deleteExport(id: string): Promise<void> {
    await this.prisma.export.delete({ where: { id } });
    this.jobStatuses.delete(id);
  }
}
