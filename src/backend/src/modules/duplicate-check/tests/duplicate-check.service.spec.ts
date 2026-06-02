import { Test, TestingModule } from '@nestjs/testing';
import { DuplicateCheckService } from '../duplicate-check.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { DevinApiService } from '../../devin-api/devin-api.service';

const EXPORT_ID = 'dup-export-id';

const mockPrismaService = {
  knowledge: { findMany: jest.fn(), count: jest.fn() },
  playbook: { findMany: jest.fn() },
  skill: { findMany: jest.fn() },
  session: { count: jest.fn(), findMany: jest.fn() },
};

const mockDevinApiService = {
  getAllKnowledges: jest.fn(),
  getAllPlaybooks: jest.fn(),
  getAllSkills: jest.fn(),
  v3GetOrgKnowledges: jest.fn(),
  v3GetEnterpriseKnowledges: jest.fn(),
  v3GetOrgPlaybooks: jest.fn(),
  v3GetEnterprisePlaybooks: jest.fn(),
};

describe('DuplicateCheckService', () => {
  let service: DuplicateCheckService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DuplicateCheckService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: DevinApiService, useValue: mockDevinApiService },
      ],
    }).compile();

    service = module.get<DuplicateCheckService>(DuplicateCheckService);
  });

  describe('checkDuplicates - knowledge', () => {
    it('should detect duplicate knowledge by trigger name', async () => {
      mockPrismaService.knowledge.findMany.mockResolvedValue([
        { id: 'local-k1', devinId: 'src-k1', title: 'Duplicate trigger', content: 'body' },
        { id: 'local-k2', devinId: 'src-k2', title: 'Unique trigger', content: 'body' },
      ]);
      // GET /v1/knowledge → { id, name, body, trigger_description }
      mockDevinApiService.getAllKnowledges.mockResolvedValue([
        { id: 'dest-k1', name: 'Duplicate trigger', body: 'existing body' },
      ]);

      const result = await service.checkDuplicates(EXPORT_ID, 'knowledge');

      expect(result.type).toBe('knowledge');
      expect(result.totalCount).toBe(2);
      expect(result.duplicateCount).toBe(1);
      expect(result.results[0].isDuplicate).toBe(true);
      expect(result.results[0].matchedId).toBe('dest-k1');
      expect(result.results[1].isDuplicate).toBe(false);
    });

    it('should return no duplicates when destination is empty', async () => {
      mockPrismaService.knowledge.findMany.mockResolvedValue([
        { id: 'k1', devinId: 'sk1', title: 'Some trigger', content: 'body' },
      ]);
      mockDevinApiService.getAllKnowledges.mockResolvedValue([]);

      const result = await service.checkDuplicates(EXPORT_ID, 'knowledge');
      expect(result.duplicateCount).toBe(0);
    });
  });

  describe('checkDuplicates - playbooks', () => {
    it('should detect duplicate playbooks by name', async () => {
      mockPrismaService.playbook.findMany.mockResolvedValue([
        { id: 'p1', devinId: 'sp1', name: 'Deploy playbook', description: '', content: '' },
      ]);
      // GET /v1/playbooks → [{ playbook_id, title, body }]
      mockDevinApiService.getAllPlaybooks.mockResolvedValue([
        { playbook_id: 'dp1', title: 'Deploy playbook', body: '' },
      ]);

      const result = await service.checkDuplicates(EXPORT_ID, 'playbooks');
      expect(result.duplicateCount).toBe(1);
      expect(result.results[0].matchedId).toBe('dp1');
    });
  });

  describe('checkDuplicates - knowledge (v3)', () => {
    it('should detect duplicates using v3 org-scoped knowledge (note_id field)', async () => {
      mockPrismaService.knowledge.findMany.mockResolvedValue([
        { id: 'local-k1', devinId: 'src-k1', title: 'Deploy note', content: 'body' },
        { id: 'local-k2', devinId: 'src-k2', title: 'Only local', content: 'body' },
      ]);
      // v3 Knowledge: note_id ではなく v1 の id とフィールド名が異なる
      mockDevinApiService.v3GetOrgKnowledges.mockResolvedValue([
        { note_id: 'v3-note-1', name: 'Deploy note', body: 'existing', trigger: '' },
      ]);

      const result = await service.checkDuplicates(EXPORT_ID, 'knowledge', 'cog_test_key', 'org-abc123');

      expect(mockDevinApiService.v3GetOrgKnowledges).toHaveBeenCalledWith('org-abc123', 'cog_test_key');
      expect(result.duplicateCount).toBe(1);
      expect(result.results[0].isDuplicate).toBe(true);
      expect(result.results[0].matchedId).toBe('v3-note-1');
      expect(result.results[1].isDuplicate).toBe(false);
    });

    it('should use enterprise scope when destOrgId is not provided (v3)', async () => {
      mockPrismaService.knowledge.findMany.mockResolvedValue([
        { id: 'local-k1', devinId: 'src-k1', title: 'Enterprise note', content: 'body' },
      ]);
      mockDevinApiService.v3GetEnterpriseKnowledges.mockResolvedValue([
        { note_id: 'v3-ent-note-1', name: 'Enterprise note', body: '', trigger: '' },
      ]);

      const result = await service.checkDuplicates(EXPORT_ID, 'knowledge', 'cog_test_key');

      expect(mockDevinApiService.v3GetEnterpriseKnowledges).toHaveBeenCalledWith('cog_test_key');
      expect(result.duplicateCount).toBe(1);
      expect(result.results[0].matchedId).toBe('v3-ent-note-1');
    });
  });

  describe('checkDuplicates - playbooks (v3)', () => {
    it('should detect duplicates using v3 org-scoped playbooks', async () => {
      mockPrismaService.playbook.findMany.mockResolvedValue([
        { id: 'p1', devinId: 'sp1', name: 'CI/CD Playbook', description: '', content: '' },
      ]);
      mockDevinApiService.v3GetOrgPlaybooks.mockResolvedValue([
        { playbook_id: 'v3-pb-1', title: 'CI/CD Playbook', body: '', access_type: 'org' },
      ]);

      const result = await service.checkDuplicates(EXPORT_ID, 'playbooks', 'cog_test_key', 'org-abc123');

      expect(mockDevinApiService.v3GetOrgPlaybooks).toHaveBeenCalledWith('org-abc123', 'cog_test_key');
      expect(result.duplicateCount).toBe(1);
      expect(result.results[0].matchedId).toBe('v3-pb-1');
    });
  });

  describe('checkDuplicates - sessions', () => {
    it('should return no duplicates for sessions (read-only)', async () => {
      mockPrismaService.session.count.mockResolvedValue(2);
      mockPrismaService.session.findMany.mockResolvedValue([
        { id: 's1', devinId: 'ds1', prompt: 'Session 1' },
        { id: 's2', devinId: 'ds2', prompt: 'Session 2' },
      ]);

      const result = await service.checkDuplicates(EXPORT_ID, 'sessions');
      expect(result.duplicateCount).toBe(0);
      expect(result.results.every((r) => !r.isDuplicate)).toBe(true);
    });
  });
});
