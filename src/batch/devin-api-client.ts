import axios, { AxiosInstance, AxiosError } from 'axios';

const DEFAULT_BASE_URL = 'https://api.devin.ai';

export class DevinApiClient {
  private client: AxiosInstance;

  constructor(apiKey: string, baseUrl?: string) {
    this.client = axios.create({
      baseURL: baseUrl || DEFAULT_BASE_URL,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    });
  }

  async validateKey(): Promise<boolean> {
    try {
      await this.client.get('/v3/enterprise/organizations', {
        params: { first: 1 },
      });
      return true;
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        if (status === 401) return false;
        // 403 = key is valid but lacks permission
        return true;
      }
      return false;
    }
  }

  async createOrgKnowledge(
    orgId: string,
    data: { name: string; body: string; trigger: string },
  ): Promise<void> {
    await this.client.post(
      `/v3/organizations/${orgId}/knowledge/notes`,
      data,
    );
  }

  async createEnterpriseKnowledge(
    data: { name: string; body: string; trigger: string },
  ): Promise<void> {
    await this.client.post('/v3/enterprise/knowledge/notes', data);
  }

  async createOrgPlaybook(
    orgId: string,
    data: { title: string; body: string },
  ): Promise<void> {
    await this.client.post(
      `/v3/organizations/${orgId}/playbooks`,
      data,
    );
  }

  async createEnterprisePlaybook(
    data: { title: string; body: string },
  ): Promise<void> {
    await this.client.post('/v3/enterprise/playbooks', data);
  }

  static isRateLimitError(err: unknown): boolean {
    return axios.isAxiosError(err) && err.response?.status === 429;
  }

  static isAuthError(err: unknown): boolean {
    if (!axios.isAxiosError(err)) return false;
    const status = err.response?.status;
    return status === 401 || status === 403;
  }

  static getErrorMessage(err: unknown): string {
    if (axios.isAxiosError(err)) {
      const ae = err as AxiosError<{ message?: string; detail?: string }>;
      const status = ae.response?.status ?? 'unknown';
      const msg =
        ae.response?.data?.message ||
        ae.response?.data?.detail ||
        ae.message;
      return `${status}: ${msg}`;
    }
    return err instanceof Error ? err.message : String(err);
  }
}
