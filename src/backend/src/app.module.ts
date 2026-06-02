import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import configuration from './config/configuration';
import { PrismaModule } from './prisma/prisma.module';
import { DevinApiModule } from './modules/devin-api/devin-api.module';
import { ExportModule } from './modules/export/export.module';
import { PreviewModule } from './modules/preview/preview.module';
import { DuplicateCheckModule } from './modules/duplicate-check/duplicate-check.module';
import { ImportModule } from './modules/import/import.module';
import { CsvImportModule } from './modules/csv-import/csv-import.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: '.env',
    }),
    PrismaModule,
    DevinApiModule,
    ExportModule,
    PreviewModule,
    DuplicateCheckModule,
    ImportModule,
    CsvImportModule,
  ],
})
export class AppModule {}
