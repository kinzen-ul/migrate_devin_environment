import { Module } from '@nestjs/common';
import { DuplicateCheckService } from './duplicate-check.service';
import { DuplicateCheckController } from './duplicate-check.controller';
import { DevinApiModule } from '../devin-api/devin-api.module';

@Module({
  imports: [DevinApiModule],
  controllers: [DuplicateCheckController],
  providers: [DuplicateCheckService],
  exports: [DuplicateCheckService],
})
export class DuplicateCheckModule {}
