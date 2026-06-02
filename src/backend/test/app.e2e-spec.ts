import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request = require('supertest');
import { ConfigModule } from '@nestjs/config';
import configuration from '../src/config/configuration';
import { PrismaModule } from '../src/prisma/prisma.module';
import { ExportModule } from '../src/modules/export/export.module';
import { PreviewModule } from '../src/modules/preview/preview.module';
import { DuplicateCheckModule } from '../src/modules/duplicate-check/duplicate-check.module';
import { ImportModule } from '../src/modules/import/import.module';
import { CsvImportModule } from '../src/modules/csv-import/csv-import.module';
import { DevinApiService } from '../src/modules/devin-api/devin-api.service';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter';

// DevinApiService をモック (実APIを叩かない)
const mockDevinApiService = {
  validateApiKey: jest.fn().mockResolvedValue(true),
  getAllSessions: jest.fn().mockResolvedValue([
    { session_id: 'sess-1', title: 'E2E test session', status: 'completed', created_at: '2026-01-01T00:00:00Z' },
  ]),
  getAllKnowledges: jest.fn().mockResolvedValue([
    { knowledge_id: 'k-1', trigger: 'E2E test trigger', body: 'E2E test body', created_at: '2026-01-01T00:00:00Z' },
  ]),
  getAllPlaybooks: jest.fn().mockResolvedValue([
    { playbook_id: 'p-1', name: 'E2E Playbook', description: 'Test', prompt: 'Do something', created_at: '2026-01-01T00:00:00Z' },
  ]),
  getAllSkills: jest.fn().mockResolvedValue([]),
  createKnowledge: jest.fn().mockImplementation((_, data) =>
    Promise.resolve({ knowledge_id: 'new-k-1', ...data }),
  ),
  updateKnowledge: jest.fn().mockImplementation((_, id, data) =>
    Promise.resolve({ knowledge_id: id, ...data }),
  ),
  createPlaybook: jest.fn().mockImplementation((_, data) =>
    Promise.resolve({ playbook_id: 'new-p-1', ...data }),
  ),
  updatePlaybook: jest.fn().mockImplementation((_, id, data) =>
    Promise.resolve({ playbook_id: id, ...data }),
  ),
};

describe('Migration Tool E2E', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.DATABASE_URL = 'file:./prisma/test.db';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
        PrismaModule,
        ExportModule,
        PreviewModule,
        DuplicateCheckModule,
        ImportModule,
        CsvImportModule,
      ],
    })
      .overrideProvider(DevinApiService)
      .useValue(mockDevinApiService)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    // テスト用DBを削除 (パスが見つからない場合は無視)
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs') as typeof import('fs');
    [
      './prisma/test.db',
      './prisma/test.db-journal',
      './prisma/test.db-wal',
      './prisma/test.db-shm',
    ].forEach((p) => { try { fs.unlinkSync(p); } catch { /* noop */ } });
  });

  describe('API validation', () => {
    it('GET /api/devin/validate?target=source', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/devin/validate?target=source')
        .expect(200);
      expect(res.body.valid).toBe(true);
    });
  });

  describe('Export flow', () => {
    let exportId: string;

    it('POST /api/exports - should start export', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/exports')
        .send({ types: ['sessions', 'knowledge', 'playbooks'] })
        .expect(201);

      expect(res.body.id).toBeDefined();
      expect(res.body.status).toBe('pending');
      exportId = res.body.id as string;
    });

    it('POST /api/exports - should reject invalid types', async () => {
      await request(app.getHttpServer())
        .post('/api/exports')
        .send({ types: ['invalid_type'] })
        .expect(400);
    });

    it('POST /api/exports - should reject empty types', async () => {
      await request(app.getHttpServer())
        .post('/api/exports')
        .send({ types: [] })
        .expect(400);
    });

    it('GET /api/exports/:id/status - should return status', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/exports/${exportId}/status`)
        .expect(200);
      expect(res.body.id).toBe(exportId);
    });

    it('GET /api/exports - should list exports', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/exports')
        .expect(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('wait for export to complete then check preview', async () => {
      // 非同期エクスポートが完了するまで最大5秒待つ
      let status = 'pending';
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 250));
        const res = await request(app.getHttpServer())
          .get(`/api/exports/${exportId}/status`);
        status = (res.body as { status: string }).status;
        if (status === 'completed' || status === 'failed') break;
      }
      expect(status).toBe('completed');
    });

    it('GET /api/exports/:id/preview/summary - should return counts', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/exports/${exportId}/preview/summary`)
        .expect(200);
      expect(res.body.exportId).toBe(exportId);
      expect(typeof res.body.counts.sessions).toBe('number');
    });

    it('GET /api/exports/:id/preview/data?type=knowledge - should return items', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/exports/${exportId}/preview/data?type=knowledge`)
        .expect(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.total).toBeGreaterThanOrEqual(0);
    });

    it('GET /api/exports/:id/duplicate-check?type=knowledge', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/exports/${exportId}/duplicate-check?type=knowledge`)
        .expect(200);
      expect(res.body.exportId).toBe(exportId);
      expect(Array.isArray(res.body.results)).toBe(true);
    });

    it('DELETE /api/exports/:id - should delete export', async () => {
      await request(app.getHttpServer())
        .delete(`/api/exports/${exportId}`)
        .expect(200);
    });
  });

  describe('Import flow', () => {
    let importExportId: string;

    beforeAll(async () => {
      // インポートテスト用にエクスポート実行
      const res = await request(app.getHttpServer())
        .post('/api/exports')
        .send({ types: ['knowledge'] });
      importExportId = (res.body as { id: string }).id;

      // 完了を待つ
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 250));
        const statusRes = await request(app.getHttpServer())
          .get(`/api/exports/${importExportId}/status`);
        if ((statusRes.body as { status: string }).status === 'completed') break;
      }
    });

    it('POST /api/imports - should import knowledge items', async () => {
      // プレビューからIDを取得
      const previewRes = await request(app.getHttpServer())
        .get(`/api/exports/${importExportId}/preview/data?type=knowledge`);
      const items = (previewRes.body as { data: { id: string }[] }).data;

      if (items.length === 0) {
        console.warn('No knowledge items to import in test');
        return;
      }

      const res = await request(app.getHttpServer())
        .post('/api/imports')
        .send({
          exportId: importExportId,
          type: 'knowledge',
          items: items.map((item: { id: string }) => ({ id: item.id, action: 'create' })),
        })
        .expect(201);

      expect(res.body.exportId).toBe(importExportId);
      expect(res.body.successCount + res.body.skippedCount + res.body.failedCount).toBe(items.length);
    });

    it('POST /api/imports - should reject invalid body', async () => {
      await request(app.getHttpServer())
        .post('/api/imports')
        .send({ exportId: importExportId, type: 'knowledge', items: [] })
        .expect(400);
    });
  });

  describe('CSV Import flow', () => {
    const knowledgeCsv = [
      '"id","name","body","trigger_description","created_at","created_by_full_name","created_by_id","macro","parent_folder_id","pinned_repo"',
      '"note-e2e-1","E2E Knowledge","E2E body text","E2E trigger","2026-01-01T00:00:00Z","taro","user-1","","",""',
      '"note-e2e-2","Another Knowledge","Another body","Another trigger","2026-01-02T00:00:00Z","hanako","user-2","","",""',
    ].join('\n');

    it('POST /api/csv-imports - should upload and parse knowledge CSV', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/csv-imports')
        .attach('file', Buffer.from(knowledgeCsv), {
          filename: 'test_knowledge.csv',
          contentType: 'text/csv',
        })
        .field('type', 'knowledge')
        .expect(201);

      expect(res.body.exportId).toBeDefined();
      expect(res.body.type).toBe('knowledge');
      expect(res.body.totalItems).toBe(2);
      expect(res.body.status).toBe('completed');
    });

    it('POST /api/csv-imports - should reject missing file', async () => {
      await request(app.getHttpServer())
        .post('/api/csv-imports')
        .field('type', 'knowledge')
        .expect(400);
    });

    it('POST /api/csv-imports - preview data accessible after upload', async () => {
      // CSVアップロード
      const uploadRes = await request(app.getHttpServer())
        .post('/api/csv-imports')
        .attach('file', Buffer.from(knowledgeCsv), {
          filename: 'test_knowledge.csv',
          contentType: 'text/csv',
        })
        .field('type', 'knowledge');

      const exportId = (uploadRes.body as { exportId: string }).exportId;

      // プレビュー確認
      const previewRes = await request(app.getHttpServer())
        .get(`/api/exports/${exportId}/preview/data?type=knowledge`)
        .expect(200);

      expect(Array.isArray(previewRes.body.data)).toBe(true);
      expect(previewRes.body.total).toBe(2);
    });
  });
});
