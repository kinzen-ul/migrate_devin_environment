import { Test, TestingModule } from '@nestjs/testing';
import { PreviewService } from '../preview.service';
import { PrismaService } from '../../../prisma/prisma.service';

const mockPrismaService = {
  session: { count: jest.fn(), findMany: jest.fn() },
  knowledge: { count: jest.fn(), findMany: jest.fn() },
  playbook: { count: jest.fn(), findMany: jest.fn() },
  skill: { count: jest.fn(), findMany: jest.fn() },
  export: { findUniqueOrThrow: jest.fn() },
};

const EXPORT_ID = 'preview-export-id';

describe('PreviewService', () => {
  let service: PreviewService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PreviewService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<PreviewService>(PreviewService);
  });

  describe('getExportSummary', () => {
    it('should return counts for all types', async () => {
      mockPrismaService.session.count.mockResolvedValue(3);
      mockPrismaService.knowledge.count.mockResolvedValue(5);
      mockPrismaService.playbook.count.mockResolvedValue(2);
      mockPrismaService.skill.count.mockResolvedValue(1);
      mockPrismaService.export.findUniqueOrThrow.mockResolvedValue({
        id: EXPORT_ID,
        createdAt: new Date('2026-01-01'),
      });

      const summary = await service.getExportSummary(EXPORT_ID);

      expect(summary.exportId).toBe(EXPORT_ID);
      expect(summary.counts.sessions).toBe(3);
      expect(summary.counts.knowledge).toBe(5);
      expect(summary.counts.playbooks).toBe(2);
      expect(summary.counts.skills).toBe(1);
    });
  });

  describe('getPreviewData - sessions', () => {
    it('should return paginated sessions', async () => {
      const sessions = [
        { id: 's1', exportId: EXPORT_ID, devinId: 'd1', prompt: 'Test prompt', status: 'completed', createdAt: new Date(), metadata: '{}' },
      ];
      mockPrismaService.session.findMany.mockResolvedValue(sessions);
      mockPrismaService.session.count.mockResolvedValue(1);

      const result = await service.getPreviewData(EXPORT_ID, 'sessions', 1, 20);

      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(result.page).toBe(1);
      expect(result.totalPages).toBe(1);
    });
  });

  describe('getPreviewData - knowledge', () => {
    it('should return paginated knowledge items with search', async () => {
      mockPrismaService.knowledge.findMany.mockResolvedValue([
        { id: 'k1', title: 'Deploy procedure', content: 'Step 1...', exportId: EXPORT_ID },
      ]);
      mockPrismaService.knowledge.count.mockResolvedValue(1);

      const result = await service.getPreviewData(EXPORT_ID, 'knowledge', 1, 20, 'Deploy');

      expect(result.data).toHaveLength(1);
      expect(mockPrismaService.knowledge.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              { title: { contains: 'Deploy' } },
            ]),
          }),
        }),
      );
    });
  });

  describe('getPreviewData - playbooks', () => {
    it('should return paginated playbooks', async () => {
      mockPrismaService.playbook.findMany.mockResolvedValue([]);
      mockPrismaService.playbook.count.mockResolvedValue(0);

      const result = await service.getPreviewData(EXPORT_ID, 'playbooks', 1, 20);
      expect(result.total).toBe(0);
      expect(result.totalPages).toBe(0);
    });
  });

  describe('getPreviewData - skills', () => {
    it('should return paginated skills', async () => {
      mockPrismaService.skill.findMany.mockResolvedValue([]);
      mockPrismaService.skill.count.mockResolvedValue(0);

      const result = await service.getPreviewData(EXPORT_ID, 'skills', 1, 20);
      expect(result.data).toHaveLength(0);
    });
  });
});
