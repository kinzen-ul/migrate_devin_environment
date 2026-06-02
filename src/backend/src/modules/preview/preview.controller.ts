import { Controller, Get, Param, Query, UsePipes, ValidationPipe } from '@nestjs/common';
import { PreviewService } from './preview.service';
import { PreviewQueryDto } from './dto/preview-query.dto';

@Controller('api/exports/:exportId/preview')
export class PreviewController {
  constructor(private readonly previewService: PreviewService) {}

  @Get('summary')
  getSummary(@Param('exportId') exportId: string) {
    return this.previewService.getExportSummary(exportId);
  }

  @Get('data')
  @UsePipes(new ValidationPipe({ whitelist: true }))
  getData(
    @Param('exportId') exportId: string,
    @Query() query: PreviewQueryDto,
  ) {
    const page = parseInt(query.page ?? '1', 10);
    const limit = Math.min(parseInt(query.limit ?? '20', 10), 100);
    return this.previewService.getPreviewData(exportId, query.type, page, limit, query.search);
  }
}
