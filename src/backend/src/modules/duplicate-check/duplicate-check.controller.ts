import { Controller, Get, Param, Query } from '@nestjs/common';
import { DuplicateCheckService } from './duplicate-check.service';
import type { PreviewDataType } from '../preview/dto/preview-query.dto';

@Controller('api/exports/:exportId/duplicate-check')
export class DuplicateCheckController {
  constructor(private readonly duplicateCheckService: DuplicateCheckService) {}

  @Get()
  check(
    @Param('exportId') exportId: string,
    @Query('type') type: string,
    @Query('destApiKey') destApiKey?: string,
    @Query('destOrgId') destOrgId?: string,
  ) {
    return this.duplicateCheckService.checkDuplicates(
      exportId,
      type as PreviewDataType,
      destApiKey,
      destOrgId,
    );
  }
}
