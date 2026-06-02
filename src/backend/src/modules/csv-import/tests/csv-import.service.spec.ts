import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, UnprocessableEntityException } from '@nestjs/common';
import { CsvImportService } from '../csv-import.service';
import { PrismaService } from '../../../prisma/prisma.service';

// PrismaService モック
const mockPrisma = {
  export: {
    create: jest.fn(),
  },
  knowledge: {
    createMany: jest.fn(),
  },
  playbook: {
    createMany: jest.fn(),
  },
  session: {
    createMany: jest.fn(),
  },
};

describe('CsvImportService', () => {
  let service: CsvImportService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CsvImportService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<CsvImportService>(CsvImportService);

    // デフォルトモック
    mockPrisma.export.create.mockResolvedValue({ id: 'test-export-id' });
    mockPrisma.knowledge.createMany.mockResolvedValue({ count: 0 });
    mockPrisma.playbook.createMany.mockResolvedValue({ count: 0 });
    mockPrisma.session.createMany.mockResolvedValue({ count: 0 });
  });

  describe('importFromBuffer - 不正なtype', () => {
    it('無効な type を指定すると BadRequestException を throw する', async () => {
      const buf = Buffer.from('id,name\n1,test\n');
      await expect(service.importFromBuffer(buf, 'invalid')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('importFromBuffer - knowledge', () => {
    it('knowledge CSV を正常にパース・保存する', async () => {
      const csv = `"id","name","body","trigger_description","created_at","created_by_full_name","created_by_id","macro","parent_folder_id","pinned_repo"
"note-abc","テストKnowledge","テスト本文","テストトリガー","2026-01-01T00:00:00Z","taro","user-1","","",""`;
      const buf = Buffer.from(csv);

      const result = await service.importFromBuffer(buf, 'knowledge');

      expect(result.exportId).toBe('test-export-id');
      expect(result.type).toBe('knowledge');
      expect(result.totalItems).toBe(1);
      expect(result.status).toBe('completed');
      expect(mockPrisma.knowledge.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.arrayContaining([
            expect.objectContaining({
              devinId: 'note-abc',
              title: 'テストKnowledge',
              content: 'テスト本文',
            }),
          ]),
        }),
      );
    });

    it('BOM 付き CSV を正常にパースする', async () => {
      // BOM = 0xEF 0xBB 0xBF
      const bom = Buffer.from([0xef, 0xbb, 0xbf]);
      const csv = Buffer.from(`"id","name","body"\n"note-bom","BOM Test","content"\n`);
      const buf = Buffer.concat([bom, csv]);

      const result = await service.importFromBuffer(buf, 'knowledge');
      expect(result.totalItems).toBe(1);
    });

    it('空の CSV は 0件で完了する', async () => {
      const csv = `"id","name","body"\n`;
      const buf = Buffer.from(csv);

      const result = await service.importFromBuffer(buf, 'knowledge');
      expect(result.totalItems).toBe(0);
      expect(mockPrisma.knowledge.createMany).not.toHaveBeenCalled();
    });
  });

  describe('importFromBuffer - playbooks', () => {
    it('playbooks CSV を正常にパース・保存する', async () => {
      const csv = `"playbook_id","title","body","status","access_type","org_id","created_at","updated_at","created_by_user_id","created_by_user_name","updated_by_user_id","updated_by_user_name","macro"
"playbook-001","テストPlaybook","本文内容","published","org","org-1","2026-01-01","2026-01-02","u-1","taro","u-1","taro",""`;
      const buf = Buffer.from(csv);

      const result = await service.importFromBuffer(buf, 'playbooks');

      expect(result.type).toBe('playbooks');
      expect(result.totalItems).toBe(1);
      expect(mockPrisma.playbook.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.arrayContaining([
            expect.objectContaining({
              devinId: 'playbook-001',
              name: 'テストPlaybook',
              content: '本文内容',
            }),
          ]),
        }),
      );
    });
  });

  describe('importFromBuffer - sessions', () => {
    it('sessions CSV を正常にパース・保存し session_id で重複排除する', async () => {
      const csv = `session_id,url,title,tags,total_messages,message_index,message_type,message_timestamp,message_username,message_content,acus_consumed,pull_request_urls,pull_request_states,created_at,updated_at
sess-001,https://example.com,テストセッション,,5,0,user,2026-01-01,taro,message1,10,,,2026-01-01,2026-01-01
sess-001,https://example.com,テストセッション,,5,1,agent,2026-01-01,devin,reply,10,,,2026-01-01,2026-01-01
sess-002,https://example.com,別セッション,,3,0,user,2026-01-02,hanako,msg,5,,,2026-01-02,2026-01-02`;
      const buf = Buffer.from(csv);

      const result = await service.importFromBuffer(buf, 'sessions');

      // 3行あるが session_id で重複排除して 2件
      expect(result.totalItems).toBe(3); // CSV行数
      expect(mockPrisma.session.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.arrayContaining([
            expect.objectContaining({ devinId: 'sess-001' }),
            expect.objectContaining({ devinId: 'sess-002' }),
          ]),
        }),
      );
      // セッションは2件だけDBへ保存
      const callArg = mockPrisma.session.createMany.mock.calls[0][0] as { data: unknown[] };
      expect(callArg.data).toHaveLength(2);
    });
  });
});
