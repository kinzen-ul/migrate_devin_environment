import { Controller, Get, Query, BadRequestException } from '@nestjs/common';
import { DevinApiService } from './devin-api.service';
import type { EnvTarget } from './devin-api.service';

@Controller('api/devin')
export class DevinApiController {
  constructor(private readonly devinApiService: DevinApiService) {}

  @Get('validate')
  async validate(
    @Query('target') target: string = 'source',
    @Query('apiKey') apiKey?: string,
  ) {
    const valid = await this.devinApiService.validateApiKey(
      target as EnvTarget,
      apiKey,
    );
    const keyType = apiKey
      ? this.devinApiService.detectKeyType(apiKey)
      : 'v1';
    return { target, valid, keyType };
  }

  /**
   * GET /api/devin/organizations?apiKey=cog_xxx
   * v3 Service User Token (cog_*) のみ対応。
   * Enterprise 配下の全 organization 一覧を返す。
   */
  @Get('organizations')
  async listOrganizations(@Query('apiKey') apiKey?: string) {
    if (!apiKey) {
      throw new BadRequestException('apiKey query parameter is required');
    }
    if (!apiKey.startsWith('cog_')) {
      throw new BadRequestException(
        'Organization listing requires a v3 Service User Token (cog_* prefix). ' +
          'Legacy API keys (apk_*) do not support this feature.',
      );
    }
    const orgs = await this.devinApiService.v3ListOrganizations(apiKey);
    return { organizations: orgs };
  }
}
