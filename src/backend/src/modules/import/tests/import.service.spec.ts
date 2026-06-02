import { Test, TestingModule } from '@nestjs/testing';
import { ImportService } from '../import.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { DevinApiService } from '../../devin-api/devin-api.service';
import { DuplicateCheckService } from '../../duplicate-check/duplicate-check.service';

const EXPORT_ID = 'import-export-id';

const mockPrismaService = {
  knowledge: { findMany: jest.fn() },
  playbook: { findMany: jest.fn() },
  skill: { findMany: jest.fn() },
};

const mockDevinApiService = {
  createKnowledge: jest.fn(),
  updateKnowledge: jest.fn(),
  createPlaybook: jest.fn(),
  updatePlaybook: jest.fn(),
  v3CreateOrgKnowledge: jest.fn(),
  v3UpdateOrgKnowledge: jest.fn(),
  v3CreateEnterpriseKnowledge: jest.fn(),
  v3CreateOrgPlaybook: jest.fn(),
  v3UpdateOrgPlaybook: jest.fn(),
  v3CreateEnterprisePlaybook: jest.fn(),
};

const mockDuplicateCheckService = {
  checkDuplicates: jest.fn(),
};

describe('ImportService', () => {
  let service: ImportService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ImportService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: DevinApiService, useValue: mockDevinApiService },
        { provide: DuplicateCheckService, useValue: mockDuplicateCheckService },
      ],
    }).compile();

    service = module.get<ImportService>(ImportService);
  });

  describe('executeImport - knowledge create', () => {
    it('should create new knowledge when action is create and no duplicate', async () => {
      mockDuplicateCheckService.checkDuplicates.mockResolvedValue({
        exportId: EXPORT_ID,
        type: 'knowledge',
        results: [{ id: 'k1', devinId: 'dk1', name: 'Test trigger', isDuplicate: false }],
        duplicateCount: 0,
        totalCount: 1,
      });
      mockPrismaService.knowledge.findMany.mockResolvedValue([
        { id: 'k1', devinId: 'dk1', title: 'Test trigger', content: 'Test body', exportId: EXPORT_ID },
      ]);
      // POST /v1/knowledge → { id, name, body }
      mockDevinApiService.createKnowledge.mockResolvedValue({
        id: 'new-dest-k1',
        name: 'Test trigger',
        body: 'Test body',
      });

      const result = await service.executeImport({
        exportId: EXPORT_ID,
        type: 'knowledge',
        items: [{ id: 'k1', action: 'create' }],
      });

      expect(result.successCount).toBe(1);
      expect(result.skippedCount).toBe(0);
      expect(result.failedCount).toBe(0);
      expect(mockDevinApiService.createKnowledge).toHaveBeenCalledWith(
        'destination',
        { name: 'Test trigger', body: 'Test body', trigger_description: 'Test trigger' },
        undefined,
      );
    });

    it('should overwrite existing knowledge when action is overwrite and duplicate exists', async () => {
      mockDuplicateCheckService.checkDuplicates.mockResolvedValue({
        exportId: EXPORT_ID,
        type: 'knowledge',
        results: [{ id: 'k2', devinId: 'dk2', name: 'Dup trigger', isDuplicate: true, matchedId: 'dest-k2' }],
        duplicateCount: 1,
        totalCount: 1,
      });
      mockPrismaService.knowledge.findMany.mockResolvedValue([
        { id: 'k2', devinId: 'dk2', title: 'Dup trigger', content: 'Updated body', exportId: EXPORT_ID },
      ]);
      mockDevinApiService.updateKnowledge.mockResolvedValue({
        knowledge_id: 'dest-k2',
        trigger: 'Dup trigger',
        body: 'Updated body',
      });

      const result = await service.executeImport({
        exportId: EXPORT_ID,
        type: 'knowledge',
        items: [{ id: 'k2', action: 'overwrite' }],
      });

      expect(result.successCount).toBe(1);
      expect(mockDevinApiService.updateKnowledge).toHaveBeenCalledWith(
        'destination',
        'dest-k2',
        { name: 'Dup trigger', body: 'Updated body' },
        undefined,
      );
    });

    it('should skip knowledge when action is skip', async () => {
      mockDuplicateCheckService.checkDuplicates.mockResolvedValue({
        exportId: EXPORT_ID,
        type: 'knowledge',
        results: [{ id: 'k3', devinId: 'dk3', name: 'Skip this', isDuplicate: false }],
        duplicateCount: 0,
        totalCount: 1,
      });
      mockPrismaService.knowledge.findMany.mockResolvedValue([
        { id: 'k3', devinId: 'dk3', title: 'Skip this', content: 'body', exportId: EXPORT_ID },
      ]);

      const result = await service.executeImport({
        exportId: EXPORT_ID,
        type: 'knowledge',
        items: [{ id: 'k3', action: 'skip' }],
      });

      expect(result.skippedCount).toBe(1);
      expect(result.successCount).toBe(0);
      expect(mockDevinApiService.createKnowledge).not.toHaveBeenCalled();
    });
  });

  describe('executeImport - playbooks create', () => {
    it('should create new playbook', async () => {
      mockDuplicateCheckService.checkDuplicates.mockResolvedValue({
        exportId: EXPORT_ID,
        type: 'playbooks',
        results: [{ id: 'p1', devinId: 'dp1', name: 'My Playbook', isDuplicate: false }],
        duplicateCount: 0,
        totalCount: 1,
      });
      mockPrismaService.playbook.findMany.mockResolvedValue([
        { id: 'p1', devinId: 'dp1', name: 'My Playbook', description: 'desc', content: 'prompt', exportId: EXPORT_ID },
      ]);
      mockDevinApiService.createPlaybook.mockResolvedValue({
        playbook_id: 'new-dp1',
        name: 'My Playbook',
      });

      const result = await service.executeImport({
        exportId: EXPORT_ID,
        type: 'playbooks',
        items: [{ id: 'p1', action: 'create' }],
      });

      expect(result.successCount).toBe(1);
      // POST /v1/playbooks → { title, body }
      expect(mockDevinApiService.createPlaybook).toHaveBeenCalledWith(
        'destination',
        { title: 'My Playbook', body: 'prompt' },
        undefined,
      );
    });
  });

  describe('executeImport - knowledge create (v3 org scope)', () => {
    it('should call v3CreateOrgKnowledge when destApiKey is cog_* and destScope is org', async () => {
      mockDuplicateCheckService.checkDuplicates.mockResolvedValue({
        exportId: EXPORT_ID,
        type: 'knowledge',
        results: [{ id: 'k-v3', devinId: 'dkv3', name: 'V3 trigger', isDuplicate: false }],
        duplicateCount: 0,
        totalCount: 1,
      });
      mockPrismaService.knowledge.findMany.mockResolvedValue([
        { id: 'k-v3', devinId: 'dkv3', title: 'V3 trigger', content: 'V3 body', exportId: EXPORT_ID },
      ]);
      mockDevinApiService.v3CreateOrgKnowledge.mockResolvedValue({
        note_id: 'v3-new-note',
        name: 'V3 trigger',
        body: 'V3 body',
        trigger: 'V3 trigger',
      });

      const result = await service.executeImport({
        exportId: EXPORT_ID,
        type: 'knowledge',
        items: [{ id: 'k-v3', action: 'create' }],
        destApiKey: 'cog_test_key',
        destOrgId: 'org-abc123',
        destScope: 'org',
      });

      expect(result.successCount).toBe(1);
      expect(mockDevinApiService.v3CreateOrgKnowledge).toHaveBeenCalledWith(
        'org-abc123',
        { name: 'V3 trigger', body: 'V3 body', trigger: 'V3 trigger' },
        'cog_test_key',
      );
      expect(result.logs[0].destId).toBe('v3-new-note');
    });

    it('should call v3CreateEnterpriseKnowledge when destScope is enterprise', async () => {
      mockDuplicateCheckService.checkDuplicates.mockResolvedValue({
        exportId: EXPORT_ID,
        type: 'knowledge',
        results: [{ id: 'k-ent', devinId: 'dkent', name: 'Ent trigger', isDuplicate: false }],
        duplicateCount: 0,
        totalCount: 1,
      });
      mockPrismaService.knowledge.findMany.mockResolvedValue([
        { id: 'k-ent', devinId: 'dkent', title: 'Ent trigger', content: 'Ent body', exportId: EXPORT_ID },
      ]);
      mockDevinApiService.v3CreateEnterpriseKnowledge.mockResolvedValue({
        note_id: 'v3-ent-note',
        name: 'Ent trigger',
        body: 'Ent body',
        trigger: 'Ent trigger',
      });

      const result = await service.executeImport({
        exportId: EXPORT_ID,
        type: 'knowledge',
        items: [{ id: 'k-ent', action: 'create' }],
        destApiKey: 'cog_test_key',
        destScope: 'enterprise',
      });

      expect(result.successCount).toBe(1);
      expect(mockDevinApiService.v3CreateEnterpriseKnowledge).toHaveBeenCalledWith(
        { name: 'Ent trigger', body: 'Ent body', trigger: 'Ent trigger' },
        'cog_test_key',
      );
      expect(result.logs[0].destId).toBe('v3-ent-note');
    });
  });

  describe('executeImport - playbooks create (v3 org scope)', () => {
    it('should call v3CreateOrgPlaybook when destApiKey is cog_* and destScope is org', async () => {
      mockDuplicateCheckService.checkDuplicates.mockResolvedValue({
        exportId: EXPORT_ID,
        type: 'playbooks',
        results: [{ id: 'p-v3', devinId: 'dpv3', name: 'V3 Playbook', isDuplicate: false }],
        duplicateCount: 0,
        totalCount: 1,
      });
      mockPrismaService.playbook.findMany.mockResolvedValue([
        { id: 'p-v3', devinId: 'dpv3', name: 'V3 Playbook', description: '', content: 'steps', exportId: EXPORT_ID },
      ]);
      mockDevinApiService.v3CreateOrgPlaybook.mockResolvedValue({
        playbook_id: 'v3-new-pb',
        title: 'V3 Playbook',
        body: 'steps',
        access_type: 'org',
      });

      const result = await service.executeImport({
        exportId: EXPORT_ID,
        type: 'playbooks',
        items: [{ id: 'p-v3', action: 'create' }],
        destApiKey: 'cog_test_key',
        destOrgId: 'org-abc123',
        destScope: 'org',
      });

      expect(result.successCount).toBe(1);
      expect(mockDevinApiService.v3CreateOrgPlaybook).toHaveBeenCalledWith(
        'org-abc123',
        { title: 'V3 Playbook', body: 'steps' },
        'cog_test_key',
      );
      expect(result.logs[0].destId).toBe('v3-new-pb');
    });
  });

  describe('executeImport - skills', () => {
    it('should mark skills import as failed (not yet supported)', async () => {
      mockDuplicateCheckService.checkDuplicates.mockResolvedValue({
        exportId: EXPORT_ID,
        type: 'skills',
        results: [{ id: 'sk1', devinId: 'dsk1', name: 'My Skill', isDuplicate: false }],
        duplicateCount: 0,
        totalCount: 1,
      });
      mockPrismaService.skill.findMany.mockResolvedValue([
        { id: 'sk1', devinId: 'dsk1', name: 'My Skill', description: '', content: '', exportId: EXPORT_ID },
      ]);

      const result = await service.executeImport({
        exportId: EXPORT_ID,
        type: 'skills',
        items: [{ id: 'sk1', action: 'create' }],
      });

      expect(result.failedCount).toBe(1);
      expect(result.logs[0].reason).toContain('not yet supported');
    });
  });
});
