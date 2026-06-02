import { Test, TestingModule } from '@nestjs/testing';
import { ExportService } from '../export.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { DevinApiService } from '../../devin-api/devin-api.service';
import { NotFoundException } from '@nestjs/common';

const mockPrismaService = {
  export: {
    create: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
    delete: jest.fn(),
  },
  session: { createMany: jest.fn() },
  knowledge: { createMany: jest.fn() },
  playbook: { createMany: jest.fn() },
  skill: { createMany: jest.fn() },
};

const mockDevinApiService = {
  getAllSessions: jest.fn(),
  getAllKnowledges: jest.fn(),
  getAllPlaybooks: jest.fn(),
  getAllSkills: jest.fn(),
};

describe('ExportService', () => {
  let service: ExportService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExportService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: DevinApiService, useValue: mockDevinApiService },
      ],
    }).compile();

    service = module.get<ExportService>(ExportService);
  });

  describe('startExport', () => {
    it('should create an export record and return pending status', async () => {
      const exportId = 'test-export-id';
      mockPrismaService.export.create.mockResolvedValue({
        id: exportId,
        createdAt: new Date(),
        status: 'pending',
        exportTypes: '["knowledge"]',
        totalItems: 0,
      });
      mockDevinApiService.getAllKnowledges.mockResolvedValue([]);
      mockPrismaService.export.update.mockResolvedValue({});
      mockPrismaService.knowledge.createMany.mockResolvedValue({ count: 0 });

      const result = await service.startExport({ types: ['knowledge'] });

      expect(result.id).toBe(exportId);
      expect(result.status).toBe('pending');
      expect(mockPrismaService.export.create).toHaveBeenCalledWith({
        data: { exportTypes: '["knowledge"]', status: 'pending' },
      });
    });

    it('should handle knowledge export with items', async () => {
      const exportId = 'export-with-items';
      mockPrismaService.export.create.mockResolvedValue({
        id: exportId,
        createdAt: new Date(),
        status: 'pending',
        exportTypes: '["knowledge"]',
        totalItems: 0,
      });
      mockDevinApiService.getAllKnowledges.mockResolvedValue([
        { knowledge_id: 'k1', trigger: 'Test trigger', body: 'Test body' },
        { knowledge_id: 'k2', trigger: 'Another trigger', body: 'Another body' },
      ]);
      mockPrismaService.knowledge.createMany.mockResolvedValue({ count: 2 });
      mockPrismaService.export.update.mockResolvedValue({});

      const result = await service.startExport({ types: ['knowledge'] });
      expect(result.id).toBe(exportId);
      // 非同期処理を少し待つ
      await new Promise((r) => setTimeout(r, 50));
    });
  });

  describe('getExportStatus', () => {
    it('should return status for existing job', async () => {
      mockPrismaService.export.create.mockResolvedValue({
        id: 'status-test-id',
        createdAt: new Date(),
        status: 'pending',
        exportTypes: '["sessions"]',
        totalItems: 0,
      });
      mockDevinApiService.getAllSessions.mockResolvedValue([]);
      mockPrismaService.session.createMany.mockResolvedValue({ count: 0 });
      mockPrismaService.export.update.mockResolvedValue({});

      const started = await service.startExport({ types: ['sessions'] });
      const status = service.getExportStatus(started.id);
      expect(status.id).toBe(started.id);
    });

    it('should throw NotFoundException for unknown id', () => {
      expect(() => service.getExportStatus('nonexistent')).toThrow(NotFoundException);
    });
  });

  describe('listExports', () => {
    it('should return list of exports from DB', async () => {
      mockPrismaService.export.findMany.mockResolvedValue([
        {
          id: 'e1',
          createdAt: new Date(),
          status: 'completed',
          exportTypes: '["knowledge"]',
          totalItems: 5,
        },
      ]);

      const list = await service.listExports();
      expect(list).toHaveLength(1);
      expect(list[0].id).toBe('e1');
    });
  });

  describe('deleteExport', () => {
    it('should delete an export record', async () => {
      mockPrismaService.export.delete.mockResolvedValue({});
      await service.deleteExport('some-id');
      expect(mockPrismaService.export.delete).toHaveBeenCalledWith({ where: { id: 'some-id' } });
    });
  });
});
