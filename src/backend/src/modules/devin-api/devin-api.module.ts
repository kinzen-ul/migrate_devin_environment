import { Module } from '@nestjs/common';
import { DevinApiService } from './devin-api.service';
import { DevinApiController } from './devin-api.controller';

@Module({
  controllers: [DevinApiController],
  providers: [DevinApiService],
  exports: [DevinApiService],
})
export class DevinApiModule {}
