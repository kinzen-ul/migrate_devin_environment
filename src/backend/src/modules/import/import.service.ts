import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DevinApiService, detectApiKeyType } from '../devin-api/devin-api.service';
import { DuplicateCheckService } from '../duplicate-check/duplicate-check.service';
import { StartImportDto, ImportAction, ImportDataType } from './dto/start-import.dto';

export interface ImportLogEntry {
  id: string;
  name: string;
  action: ImportAction;
  status: 'success' | 'skipped' | 'failed';
  reason?: string;
  destId?: string;
}

export interface ImportResult {
  exportId: string;
  type: ImportDataType;
  logs: ImportLogEntry[];
  successCount: number;
  skippedCount: number;
  failedCount: number;
}

@Injectable()
export class ImportService {
  private readonly logger = new Logger(ImportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly devinApi: DevinApiService,
    private readonly duplicateCheck: DuplicateCheckService,
  ) {}

  async executeImport(dto: StartImportDto): Promise<ImportResult> {
    const { exportId, type, items, destApiKey, destOrgId, destScope } = dto;
    const keyType = destApiKey ? detectApiKeyType(destApiKey) : 'v1';
    const useV3 = keyType === 'v3' && !!destApiKey;

    const logs: ImportLogEntry[] = [];
    const idSet = new Set(items.map((i) => i.id));
    const actionMap = new Map(items.map((i) => [i.id, i.action]));

    // 重複チェック情報取得
    const dupResult = await this.duplicateCheck.checkDuplicates(exportId, type, destApiKey, destOrgId);
    const dupMap = new Map(dupResult.results.map((r) => [r.id, r]));

    switch (type) {
      case 'knowledge': {
        const dbItems = await this.prisma.knowledge.findMany({
          where: { exportId, id: { in: [...idSet] } },
        });

        for (const item of dbItems) {
          const action = actionMap.get(item.id) ?? 'skip';
          const dup = dupMap.get(item.id);

          try {
            if (action === 'skip') {
              logs.push({ id: item.id, name: item.title, action, status: 'skipped' });
              continue;
            }

            if (action === 'overwrite' && dup?.isDuplicate && dup.matchedId) {
              if (useV3 && destOrgId) {
                // PUT /v3/organizations/{org_id}/knowledge/notes/{note_id}
                await this.devinApi.v3UpdateOrgKnowledge(destOrgId, dup.matchedId, {
                  name: item.title, body: item.content,
                }, destApiKey!);
              } else {
                // PUT /v1/knowledge/:id
                await this.devinApi.updateKnowledge('destination', dup.matchedId, {
                  name: item.title, body: item.content,
                }, destApiKey);
              }
              logs.push({ id: item.id, name: item.title, action, status: 'success', destId: dup.matchedId });
            } else {
              let destId: string;
              if (useV3 && destScope === 'enterprise') {
                // POST /v3/enterprise/knowledge/notes
                const created = await this.devinApi.v3CreateEnterpriseKnowledge(
                  { name: item.title, body: item.content, trigger: item.title },
                  destApiKey!,
                );
                destId = created.note_id;
              } else if (useV3 && destOrgId) {
                // POST /v3/organizations/{org_id}/knowledge/notes
                const created = await this.devinApi.v3CreateOrgKnowledge(
                  destOrgId,
                  { name: item.title, body: item.content, trigger: item.title },
                  destApiKey!,
                );
                destId = created.note_id;
              } else {
                // POST /v1/knowledge
                const created = await this.devinApi.createKnowledge('destination', {
                  name: item.title, body: item.content, trigger_description: item.title,
                }, destApiKey);
                destId = created.id;
              }
              logs.push({ id: item.id, name: item.title, action, status: 'success', destId });
            }
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            this.logger.error(`Failed to import knowledge ${item.id}: ${msg}`);
            logs.push({ id: item.id, name: item.title, action, status: 'failed', reason: msg });
          }
        }
        break;
      }

      case 'playbooks': {
        const dbItems = await this.prisma.playbook.findMany({
          where: { exportId, id: { in: [...idSet] } },
        });

        for (const item of dbItems) {
          const action = actionMap.get(item.id) ?? 'skip';
          const dup = dupMap.get(item.id);

          try {
            if (action === 'skip') {
              logs.push({ id: item.id, name: item.name, action, status: 'skipped' });
              continue;
            }

            if (action === 'overwrite' && dup?.isDuplicate && dup.matchedId) {
              if (useV3 && destOrgId) {
                // PUT /v3/organizations/{org_id}/playbooks/{playbook_id}
                await this.devinApi.v3UpdateOrgPlaybook(destOrgId, dup.matchedId, {
                  title: item.name, body: item.content,
                }, destApiKey!);
              } else {
                // PUT /v1/playbooks/:id
                await this.devinApi.updatePlaybook('destination', dup.matchedId, {
                  title: item.name, body: item.content,
                }, destApiKey);
              }
              logs.push({ id: item.id, name: item.name, action, status: 'success', destId: dup.matchedId });
            } else {
              let destId: string;
              if (useV3 && destScope === 'enterprise') {
                // POST /v3/enterprise/playbooks
                const created = await this.devinApi.v3CreateEnterprisePlaybook(
                  { title: item.name, body: item.content },
                  destApiKey!,
                );
                destId = created.playbook_id;
              } else if (useV3 && destOrgId) {
                // POST /v3/organizations/{org_id}/playbooks
                const created = await this.devinApi.v3CreateOrgPlaybook(
                  destOrgId,
                  { title: item.name, body: item.content },
                  destApiKey!,
                );
                destId = created.playbook_id;
              } else {
                // POST /v1/playbooks
                const created = await this.devinApi.createPlaybook('destination', {
                  title: item.name, body: item.content,
                }, destApiKey);
                destId = created.playbook_id;
              }
              logs.push({ id: item.id, name: item.name, action, status: 'success', destId });
            }
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            this.logger.error(`Failed to import playbook ${item.id}: ${msg}`);
            logs.push({ id: item.id, name: item.name, action, status: 'failed', reason: msg });
          }
        }
        break;
      }

      case 'skills': {
        const dbItems = await this.prisma.skill.findMany({
          where: { exportId, id: { in: [...idSet] } },
        });

        for (const item of dbItems) {
          const action = actionMap.get(item.id) ?? 'skip';
          logs.push({
            id: item.id,
            name: item.name,
            action,
            status: action === 'skip' ? 'skipped' : 'failed',
            reason: action !== 'skip' ? 'Skills import API not yet supported' : undefined,
          });
        }
        break;
      }
    }

    return {
      exportId,
      type,
      logs,
      successCount: logs.filter((l) => l.status === 'success').length,
      skippedCount: logs.filter((l) => l.status === 'skipped').length,
      failedCount: logs.filter((l) => l.status === 'failed').length,
    };
  }
}
