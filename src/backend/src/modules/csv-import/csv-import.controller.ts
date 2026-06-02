import {
  BadRequestException,
  Body,
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Express } from 'express';
import { CsvImportService } from './csv-import.service';

@Controller('api/csv-imports')
export class CsvImportController {
  constructor(private readonly csvImportService: CsvImportService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  async uploadCsv(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('type') type: string,
  ) {
    if (!file) {
      throw new BadRequestException('CSV file is required');
    }
    if (!type) {
      throw new BadRequestException('type field is required');
    }
    return this.csvImportService.importFromBuffer(file.buffer, type);
  }
}
