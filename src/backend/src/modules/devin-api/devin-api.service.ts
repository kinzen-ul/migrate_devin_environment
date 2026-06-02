import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';

export type EnvTarget = 'source' | 'destination';

/** APIキーの種別。cog_* は v3 Service User Token、それ以外は v1 Legacy Key */
export type ApiKeyType = 'v3' | 'v1';

/** APIキー文字列から種別を判定する */
export function detectApiKeyType(apiKey: string): ApiKeyType {
  return apiKey.startsWith('cog_') ? 'v3' : 'v1';
}

// -------------------------------------------------------
// Devin API v3 レスポンス型
// -------------------------------------------------------

/** v3 汎用ページネーションラッパー */
export interface V3Paginated<T> {
  items: T[];
  has_next_page: boolean;
  end_cursor: string | null;
  total?: number | null;
}

/** GET /v3/enterprise/organizations → V3Paginated<V3Organization> */
export interface V3Organization {
  org_id: string;
  name: string;
  created_at: number;
  updated_at: number;
  max_cycle_acu_limit: number | null;
  max_session_acu_limit: number | null;
}

/**
 * GET /v3/organizations/{org_id}/knowledge/notes
 * GET /v3/enterprise/knowledge/notes
 */
export interface V3KnowledgeNote {
  note_id: string;
  name: string;
  body: string;
  trigger: string;
  folder_id: string | null;
  folder_path: string;
  is_enabled: boolean;
  access_type: 'enterprise' | 'org';
  org_id: string | null;
  macro: string | null;
  pinned_repo: string | null;
  created_at: number;
  updated_at: number;
}

/**
 * GET /v3/organizations/{org_id}/playbooks
 * GET /v3/enterprise/playbooks
 */
export interface V3Playbook {
  playbook_id: string;
  title: string;
  body: string;
  macro: string | null;
  access_type: 'enterprise' | 'org';
  org_id: string | null;
  created_by: string;
  updated_by: string;
  created_at: number;
  updated_at: number;
}

/** GET /v3/organizations/{org_id}/sessions */
export interface V3Session {
  session_id: string;
  url: string;
  status: string;
  status_detail?: string | null;
  title?: string | null;
  tags: string[];
  org_id: string;
  created_at: number;
  updated_at: number;
  acus_consumed: number;
  user_id?: string | null;
  is_archived: boolean;
  [key: string]: unknown;
}

// -------------------------------------------------------
// Devin API v1 実際のレスポンス型
// -------------------------------------------------------

/** GET /v1/sessions → { sessions: SessionSummary[] } */
export interface DevinSession {
  session_id: string;
  title?: string;
  status: string;
  created_at: string;
  updated_at?: string;
  tags?: string[];
  [key: string]: unknown;
}

/** GET /v1/knowledge → { knowledge: KnowledgeResponse[], folders: FolderResponse[] } */
export interface DevinKnowledge {
  id: string;
  name: string;
  body: string;
  trigger_description?: string;
  created_at?: string;
  [key: string]: unknown;
}

/** GET /v1/playbooks → PlaybookResponse[] (直接配列) */
export interface DevinPlaybook {
  playbook_id: string;
  title: string;
  body: string;
  created_at?: string;
  [key: string]: unknown;
}

export interface DevinSkill {
  skill_id?: string;
  name: string;
  description?: string;
  content?: string;
  created_at?: string;
  [key: string]: unknown;
}

@Injectable()
export class DevinApiService {
  private readonly logger = new Logger(DevinApiService.name);
  private readonly baseUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.baseUrl =
      this.configService.get<string>('devin.apiBaseUrl') ??
      'https://api.devin.ai';
  }

  private getKeyForTarget(target: EnvTarget): string {
    return target === 'source'
      ? (this.configService.get<string>('devin.sourceApiKey') ?? '')
      : (this.configService.get<string>('devin.destinationApiKey') ?? '');
  }

  private createClientFromKey(apiKey: string): AxiosInstance {
    return axios.create({
      baseURL: this.baseUrl,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    });
  }

  private createClient(target: EnvTarget, explicitKey?: string): AxiosInstance {
    const key = explicitKey ?? this.getKeyForTarget(target);
    return this.createClientFromKey(key);
  }

  // -------------------------------------------------------
  // 検証
  // -------------------------------------------------------

  async validateApiKey(target: EnvTarget, explicitKey?: string): Promise<boolean> {
    const apiKey = explicitKey ?? this.getKeyForTarget(target);
    const client = this.createClientFromKey(apiKey);

    if (detectApiKeyType(apiKey) === 'v3') {
      // cog_* キー: v3 エンドポイントで検証
      // 401 = 無効キー、200/403 etc. = 有効キー
      try {
        await client.get('/v3/enterprise/organizations', { params: { first: 1 } });
        return true;
      } catch (err: unknown) {
        if (axios.isAxiosError(err)) {
          const status = err.response?.status;
          // 401 = 認証失敗 → 無効
          if (status === 401) {
            this.logger.warn(`v3 API key validation failed (401) for ${target}`);
            return false;
          }
          // 403 = 認証は通ったが権限なし → キーは有効
          return true;
        }
        this.logger.warn(`v3 API key validation error for ${target}: ${String(err)}`);
        return false;
      }
    } else {
      // apk_* キー: v1 エンドポイントで検証
      try {
        await client.get('/v1/sessions', { params: { limit: 1 } });
        return true;
      } catch (err: unknown) {
        this.logger.warn(`v1 API key validation failed for ${target}: ${String(err)}`);
        return false;
      }
    }
  }

  // -------------------------------------------------------
  // Sessions  GET /v1/sessions → { sessions: DevinSession[] }
  // offsetベースのページネーション (next_cursor は存在しない)
  // -------------------------------------------------------

  async getSessions(
    target: EnvTarget,
    offset = 0,
    limit = 100,
    apiKey?: string,
  ): Promise<{ sessions: DevinSession[] }> {
    const client = this.createClient(target, apiKey);
    const res = await client.get<{ sessions: DevinSession[] }>('/v1/sessions', {
      params: { limit, offset },
    });
    return res.data;
  }

  async getAllSessions(target: EnvTarget, apiKey?: string): Promise<DevinSession[]> {
    const all: DevinSession[] = [];
    const limit = 100;
    let offset = 0;

    while (true) {
      const res = await this.getSessions(target, offset, limit, apiKey);
      const batch = res.sessions ?? [];
      all.push(...batch);
      if (batch.length < limit) break;
      offset += limit;
    }

    return all;
  }

  // -------------------------------------------------------
  // Knowledge  GET /v1/knowledge → { knowledge: DevinKnowledge[], folders: [...] }
  // ページネーションなし (全件一括返却)
  // -------------------------------------------------------

  async getAllKnowledges(target: EnvTarget, apiKey?: string): Promise<DevinKnowledge[]> {
    const client = this.createClient(target, apiKey);
    const res = await client.get<{ knowledge: DevinKnowledge[] }>('/v1/knowledge');
    return res.data.knowledge ?? [];
  }

  /**
   * POST /v1/knowledge
   * body: { name, body, trigger_description }
   * response: DevinKnowledge (with id)
   */
  async createKnowledge(
    target: EnvTarget,
    data: { name: string; body: string; trigger_description?: string },
    apiKey?: string,
  ): Promise<DevinKnowledge> {
    const client = this.createClient(target, apiKey);
    const res = await client.post<DevinKnowledge>('/v1/knowledge', data);
    return res.data;
  }

  /**
   * PUT /v1/knowledge/:id
   * body: { name?, body?, trigger_description? }
   */
  async updateKnowledge(
    target: EnvTarget,
    knowledgeId: string,
    data: { name?: string; body?: string; trigger_description?: string },
    apiKey?: string,
  ): Promise<DevinKnowledge> {
    const client = this.createClient(target, apiKey);
    const res = await client.put<DevinKnowledge>(
      `/v1/knowledge/${knowledgeId}`,
      data,
    );
    return res.data;
  }

  async deleteKnowledge(
    target: EnvTarget,
    knowledgeId: string,
    apiKey?: string,
  ): Promise<void> {
    const client = this.createClient(target, apiKey);
    await client.delete(`/v1/knowledge/${knowledgeId}`);
  }

  // -------------------------------------------------------
  // Playbooks  GET /v1/playbooks → DevinPlaybook[] (直接配列)
  // ページネーションなし
  // -------------------------------------------------------

  async getAllPlaybooks(target: EnvTarget, apiKey?: string): Promise<DevinPlaybook[]> {
    const client = this.createClient(target, apiKey);
    const res = await client.get<DevinPlaybook[]>('/v1/playbooks');
    return Array.isArray(res.data) ? res.data : [];
  }

  /**
   * POST /v1/playbooks
   * body: { title, body }
   * response: DevinPlaybook (with playbook_id)
   */
  async createPlaybook(
    target: EnvTarget,
    data: { title: string; body: string },
    apiKey?: string,
  ): Promise<DevinPlaybook> {
    const client = this.createClient(target, apiKey);
    const res = await client.post<DevinPlaybook>('/v1/playbooks', data);
    return res.data;
  }

  /**
   * PUT /v1/playbooks/:id
   * body: { title?, body? }
   */
  async updatePlaybook(
    target: EnvTarget,
    playbookId: string,
    data: { title?: string; body?: string },
    apiKey?: string,
  ): Promise<DevinPlaybook> {
    const client = this.createClient(target, apiKey);
    const res = await client.put<DevinPlaybook>(
      `/v1/playbooks/${playbookId}`,
      data,
    );
    return res.data;
  }

  // -------------------------------------------------------
  // v3 API 共通ユーティリティ
  // -------------------------------------------------------

  /** APIキー種別を判定して返す */
  detectKeyType(apiKey: string): ApiKeyType {
    return detectApiKeyType(apiKey);
  }

  /** v3 cursor-based ページネーションで全件取得する汎用ヘルパー */
  private async v3FetchAll<T>(
    client: AxiosInstance,
    url: string,
    extraParams: Record<string, unknown> = {},
  ): Promise<T[]> {
    const all: T[] = [];
    let cursor: string | null = null;

    while (true) {
      const params: Record<string, unknown> = { first: 100, ...extraParams };
      if (cursor) params.after = cursor;

      const res = await client.get<V3Paginated<T>>(url, { params });
      const page = res.data;
      all.push(...(page.items ?? []));
      if (!page.has_next_page) break;
      cursor = page.end_cursor ?? null;
      if (!cursor) break;
    }

    return all;
  }

  // -------------------------------------------------------
  // v3: Organization 一覧
  // GET /v3/enterprise/organizations
  // 必要権限: ManageOrganizations (enterprise)
  // -------------------------------------------------------

  async v3ListOrganizations(apiKey: string): Promise<V3Organization[]> {
    const client = this.createClientFromKey(apiKey);
    return this.v3FetchAll<V3Organization>(
      client,
      '/v3/enterprise/organizations',
    );
  }

  // -------------------------------------------------------
  // v3: Knowledge Notes
  // -------------------------------------------------------

  /**
   * GET /v3/organizations/{org_id}/knowledge/notes
   * 必要権限: ManageAccountKnowledge (org)
   */
  async v3GetOrgKnowledges(orgId: string, apiKey: string): Promise<V3KnowledgeNote[]> {
    const client = this.createClientFromKey(apiKey);
    return this.v3FetchAll<V3KnowledgeNote>(
      client,
      `/v3/organizations/${orgId}/knowledge/notes`,
    );
  }

  /**
   * GET /v3/enterprise/knowledge/notes
   * 必要権限: ManageAccountKnowledge (enterprise)
   * @param accessType org のみ / enterprise のみ / 両方(未指定)
   */
  async v3GetEnterpriseKnowledges(
    apiKey: string,
    accessType?: 'org' | 'enterprise',
  ): Promise<V3KnowledgeNote[]> {
    const client = this.createClientFromKey(apiKey);
    const extra = accessType ? { access_type: accessType } : {};
    return this.v3FetchAll<V3KnowledgeNote>(
      client,
      '/v3/enterprise/knowledge/notes',
      extra,
    );
  }

  /**
   * POST /v3/organizations/{org_id}/knowledge/notes
   * body: { name, body, trigger }
   */
  async v3CreateOrgKnowledge(
    orgId: string,
    data: { name: string; body: string; trigger: string },
    apiKey: string,
  ): Promise<V3KnowledgeNote> {
    const client = this.createClientFromKey(apiKey);
    const res = await client.post<V3KnowledgeNote>(
      `/v3/organizations/${orgId}/knowledge/notes`,
      data,
    );
    return res.data;
  }

  /**
   * PUT /v3/organizations/{org_id}/knowledge/notes/{note_id}
   */
  async v3UpdateOrgKnowledge(
    orgId: string,
    noteId: string,
    data: { name?: string; body?: string; trigger?: string },
    apiKey: string,
  ): Promise<V3KnowledgeNote> {
    const client = this.createClientFromKey(apiKey);
    const res = await client.put<V3KnowledgeNote>(
      `/v3/organizations/${orgId}/knowledge/notes/${noteId}`,
      data,
    );
    return res.data;
  }

  /**
   * POST /v3/enterprise/knowledge/notes
   * Enterprise スコープで作成 (全org共有)
   */
  async v3CreateEnterpriseKnowledge(
    data: { name: string; body: string; trigger: string },
    apiKey: string,
  ): Promise<V3KnowledgeNote> {
    const client = this.createClientFromKey(apiKey);
    const res = await client.post<V3KnowledgeNote>(
      '/v3/enterprise/knowledge/notes',
      data,
    );
    return res.data;
  }

  // -------------------------------------------------------
  // v3: Playbooks
  // -------------------------------------------------------

  /**
   * GET /v3/organizations/{org_id}/playbooks
   * 必要権限: ManageAccountPlaybooks (org)
   */
  async v3GetOrgPlaybooks(orgId: string, apiKey: string): Promise<V3Playbook[]> {
    const client = this.createClientFromKey(apiKey);
    return this.v3FetchAll<V3Playbook>(
      client,
      `/v3/organizations/${orgId}/playbooks`,
    );
  }

  /**
   * GET /v3/enterprise/playbooks
   * 必要権限: ManageAccountPlaybooks (enterprise)
   */
  async v3GetEnterprisePlaybooks(apiKey: string): Promise<V3Playbook[]> {
    const client = this.createClientFromKey(apiKey);
    return this.v3FetchAll<V3Playbook>(client, '/v3/enterprise/playbooks');
  }

  /**
   * POST /v3/organizations/{org_id}/playbooks
   * body: { title, body }
   */
  async v3CreateOrgPlaybook(
    orgId: string,
    data: { title: string; body: string },
    apiKey: string,
  ): Promise<V3Playbook> {
    const client = this.createClientFromKey(apiKey);
    const res = await client.post<V3Playbook>(
      `/v3/organizations/${orgId}/playbooks`,
      data,
    );
    return res.data;
  }

  /**
   * PUT /v3/organizations/{org_id}/playbooks/{playbook_id}
   */
  async v3UpdateOrgPlaybook(
    orgId: string,
    playbookId: string,
    data: { title?: string; body?: string },
    apiKey: string,
  ): Promise<V3Playbook> {
    const client = this.createClientFromKey(apiKey);
    const res = await client.put<V3Playbook>(
      `/v3/organizations/${orgId}/playbooks/${playbookId}`,
      data,
    );
    return res.data;
  }

  /**
   * POST /v3/enterprise/playbooks
   * Enterprise スコープで作成 (全org共有)
   */
  async v3CreateEnterprisePlaybook(
    data: { title: string; body: string },
    apiKey: string,
  ): Promise<V3Playbook> {
    const client = this.createClientFromKey(apiKey);
    const res = await client.post<V3Playbook>('/v3/enterprise/playbooks', data);
    return res.data;
  }

  // -------------------------------------------------------
  // v3: Sessions
  // GET /v3/organizations/{org_id}/sessions
  // 必要権限: ViewOrgSessions (org)
  // -------------------------------------------------------

  async v3GetOrgSessions(orgId: string, apiKey: string): Promise<V3Session[]> {
    const client = this.createClientFromKey(apiKey);
    return this.v3FetchAll<V3Session>(
      client,
      `/v3/organizations/${orgId}/sessions`,
    );
  }

  // -------------------------------------------------------
  // Skills (beta / fallback)
  // -------------------------------------------------------

  async getAllSkills(target: EnvTarget, apiKey?: string): Promise<DevinSkill[]> {
    try {
      const client = this.createClient(target, apiKey);
      const res = await client.get<DevinSkill[] | { data: DevinSkill[] }>('/v1/skills');
      if (Array.isArray(res.data)) return res.data;
      const obj = res.data as { data?: DevinSkill[] };
      return obj.data ?? [];
    } catch {
      this.logger.warn(
        `Skills API not available for ${target} - returning empty list`,
      );
      return [];
    }
  }
}
