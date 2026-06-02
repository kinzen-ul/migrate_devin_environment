import { Body, Controller, Post, UsePipes, ValidationPipe } from '@nestjs/common';
import { ImportService } from './import.service';
import { StartImportDto } from './dto/start-import.dto';

@Controller('api/imports')
export class ImportController {
  constructor(private readonly importService: ImportService) {}

  @Post()
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  async executeImport(@Body() dto: StartImportDto) {
    return this.importService.executeImport(dto);
  }
}
