import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ExportService } from './export.service';
import { StartExportDto } from './dto/start-export.dto';

@Controller('api/exports')
export class ExportController {
  constructor(private readonly exportService: ExportService) {}

  @Get()
  async listExports() {
    return this.exportService.listExports();
  }

  @Post()
  @UsePipes(new ValidationPipe({ whitelist: true }))
  async startExport(@Body() dto: StartExportDto) {
    return this.exportService.startExport(dto);
  }

  @Get(':id/status')
  getStatus(@Param('id') id: string) {
    return this.exportService.getExportStatus(id);
  }

  @Delete(':id')
  async deleteExport(@Param('id') id: string) {
    await this.exportService.deleteExport(id);
    return { success: true };
  }
}
