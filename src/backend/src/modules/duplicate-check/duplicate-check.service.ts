import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DevinApiService, detectApiKeyType } from '../devin-api/devin-api.service';
import { PreviewDataType } from '../preview/dto/preview-query.dto';

export interface DuplicateResult {
  id: string;
  devinId: string;
  name: string;
  isDuplicate: boolean;
  matchedId?: string;
  matchedName?: string;
}

export interface DuplicateCheckResult {
  exportId: string;
  type: PreviewDataType;
  results: DuplicateResult[];
  duplicateCount: number;
  totalCount: number;
}

@Injectable()
export class DuplicateCheckService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly devinApi: DevinApiService,
  ) {}

  async checkDuplicates(
    exportId: string,
    type: PreviewDataType,
    destApiKey?: string,
    destOrgId?: string,
  ): Promise<DuplicateCheckResult> {
    switch (type) {
      case 'knowledge':
        return this.checkKnowledgeDuplicates(exportId, destApiKey, destOrgId);
      case 'playbooks':
        return this.checkPlaybookDuplicates(exportId, destApiKey, destOrgId);
      case 'skills':
        return this.checkSkillDuplicates(exportId, destApiKey);
      case 'sessions':
        // セッションは参照のみなので重複チェック不要 (全件新規扱い)
        return this.mockNoCheck(exportId, 'sessions');
    }
  }

  private async checkKnowledgeDuplicates(
    exportId: string,
    destApiKey?: string,
    destOrgId?: string,
  ): Promise<DuplicateCheckResult> {
    const keyType = destApiKey ? detectApiKeyType(destApiKey) : 'v1';
    const useV3 = keyType === 'v3' && !!destApiKey;

    const [exportedItems, destItems] = await Promise.all([
      this.prisma.knowledge.findMany({ where: { exportId } }),
      useV3 && destOrgId
        ? this.devinApi.v3GetOrgKnowledges(destOrgId, destApiKey!)
        : useV3
          ? this.devinApi.v3GetEnterpriseKnowledges(destApiKey!)
          : this.devinApi.getAllKnowledges('destination', destApiKey),
    ]);

    // name → id のマップ (v3 は note_id、v1 は id)
    type KnownKey = { note_id?: string; id?: string; name: string };
    const destByName = new Map<string, KnownKey>(
      (destItems as KnownKey[]).map((k) => [k.name, k]),
    );

    const results: DuplicateResult[] = exportedItems.map((item) => {
      const match = destByName.get(item.title);
      const matchedId = match ? (match.note_id ?? match.id) : undefined;
      return {
        id: item.id,
        devinId: item.devinId,
        name: item.title,
        isDuplicate: !!match,
        matchedId,
        matchedName: match?.name,
      };
    });

    return {
      exportId,
      type: 'knowledge',
      results,
      duplicateCount: results.filter((r) => r.isDuplicate).length,
      totalCount: results.length,
    };
  }

  private async checkPlaybookDuplicates(
    exportId: string,
    destApiKey?: string,
    destOrgId?: string,
  ): Promise<DuplicateCheckResult> {
    const keyType = destApiKey ? detectApiKeyType(destApiKey) : 'v1';
    const useV3 = keyType === 'v3' && !!destApiKey;

    const [exportedItems, destItems] = await Promise.all([
      this.prisma.playbook.findMany({ where: { exportId } }),
      useV3 && destOrgId
        ? this.devinApi.v3GetOrgPlaybooks(destOrgId, destApiKey!)
        : useV3
          ? this.devinApi.v3GetEnterprisePlaybooks(destApiKey!)
          : this.devinApi.getAllPlaybooks('destination', destApiKey),
    ]);

    // v1/v3 ともに playbook_id, title フィールドは同じ
    const destByTitle = new Map(
      (destItems as { playbook_id: string; title: string }[]).map((p) => [p.title, p]),
    );

    const results: DuplicateResult[] = exportedItems.map((item) => {
      const match = destByTitle.get(item.name);
      return {
        id: item.id,
        devinId: item.devinId,
        name: item.name,
        isDuplicate: !!match,
        matchedId: match?.playbook_id,
        matchedName: match?.title,
      };
    });

    return {
      exportId,
      type: 'playbooks',
      results,
      duplicateCount: results.filter((r) => r.isDuplicate).length,
      totalCount: results.length,
    };
  }

  private async checkSkillDuplicates(exportId: string, destApiKey?: string): Promise<DuplicateCheckResult> {
    const [exportedItems, destItems] = await Promise.all([
      this.prisma.skill.findMany({ where: { exportId } }),
      this.devinApi.getAllSkills('destination', destApiKey),
    ]);

    const destByName = new Map(destItems.map((s) => [s.name, s]));

    const results: DuplicateResult[] = exportedItems.map((item) => {
      const match = destByName.get(item.name);
      return {
        id: item.id,
        devinId: item.devinId,
        name: item.name,
        isDuplicate: !!match,
        matchedId: match?.skill_id,
        matchedName: match?.name,
      };
    });

    return {
      exportId,
      type: 'skills',
      results,
      duplicateCount: results.filter((r) => r.isDuplicate).length,
      totalCount: results.length,
    };
  }

  private async mockNoCheck(exportId: string, type: PreviewDataType): Promise<DuplicateCheckResult> {
    const count = await this.prisma.session.count({ where: { exportId } });
    const items = await this.prisma.session.findMany({ where: { exportId }, select: { id: true, devinId: true, prompt: true } });
    return {
      exportId,
      type,
      results: items.map((s) => ({ id: s.id, devinId: s.devinId, name: s.prompt, isDuplicate: false })),
      duplicateCount: 0,
      totalCount: count,
    };
  }
}
