import { IsArray, IsIn, ArrayNotEmpty, IsOptional, IsString } from 'class-validator';

export type DataType = 'sessions' | 'knowledge' | 'playbooks' | 'skills';

export class StartExportDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(['sessions', 'knowledge', 'playbooks', 'skills'], { each: true })
  types: DataType[];

  @IsOptional()
  @IsString()
  sourceApiKey?: string;

  /**
   * v3 API (cog_* キー) のときに使用する source org ID。
   * 未指定の場合: v3 Enterprise スコープで全データを取得。
   */
  @IsOptional()
  @IsString()
  sourceOrgId?: string;
}
