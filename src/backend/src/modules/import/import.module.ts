import { Module } from '@nestjs/common';
import { ImportService } from './import.service';
import { ImportController } from './import.controller';
import { DevinApiModule } from '../devin-api/devin-api.module';
import { DuplicateCheckModule } from '../duplicate-check/duplicate-check.module';

@Module({
  imports: [DevinApiModule, DuplicateCheckModule],
  controllers: [ImportController],
  providers: [ImportService],
})
export class ImportModule {}
