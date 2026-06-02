import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PreviewDataType } from './dto/preview-query.dto';

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ExportSummary {
  exportId: string;
  counts: Record<PreviewDataType, number>;
  createdAt: string;
}

@Injectable()
export class PreviewService {
  constructor(private readonly prisma: PrismaService) {}

  async getExportSummary(exportId: string): Promise<ExportSummary> {
    const [sessions, knowledges, playbooks, skills, exp] = await Promise.all([
      this.prisma.session.count({ where: { exportId } }),
      this.prisma.knowledge.count({ where: { exportId } }),
      this.prisma.playbook.count({ where: { exportId } }),
      this.prisma.skill.count({ where: { exportId } }),
      this.prisma.export.findUniqueOrThrow({ where: { id: exportId } }),
    ]);

    return {
      exportId,
      counts: { sessions, knowledge: knowledges, playbooks, skills },
      createdAt: exp.createdAt.toISOString(),
    };
  }

  async getPreviewData(
    exportId: string,
    type: PreviewDataType,
    page: number,
    limit: number,
    search?: string,
  ): Promise<PaginatedResult<unknown>> {
    const skip = (page - 1) * limit;

    switch (type) {
      case 'sessions': {
        const where = {
          exportId,
          ...(search ? { prompt: { contains: search } } : {}),
        };
        const [data, total] = await Promise.all([
          this.prisma.session.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
          this.prisma.session.count({ where }),
        ]);
        return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
      }

      case 'knowledge': {
        const where = {
          exportId,
          ...(search ? { OR: [{ title: { contains: search } }, { content: { contains: search } }] } : {}),
        };
        const [data, total] = await Promise.all([
          this.prisma.knowledge.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
          this.prisma.knowledge.count({ where }),
        ]);
        return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
      }

      case 'playbooks': {
        const where = {
          exportId,
          ...(search ? { name: { contains: search } } : {}),
        };
        const [data, total] = await Promise.all([
          this.prisma.playbook.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
          this.prisma.playbook.count({ where }),
        ]);
        return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
      }

      case 'skills': {
        const where = {
          exportId,
          ...(search ? { name: { contains: search } } : {}),
        };
        const [data, total] = await Promise.all([
          this.prisma.skill.findMany({ where, skip, take: limit, orderBy: { createdAt: 'desc' } }),
          this.prisma.skill.count({ where }),
        ]);
        return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
      }
    }
  }
}
