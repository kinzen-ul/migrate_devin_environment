import { IsArray, IsIn, IsOptional, IsString, ValidateNested, ArrayNotEmpty } from 'class-validator';
import { Type } from 'class-transformer';

export type ImportAction = 'skip' | 'overwrite' | 'create';
export type ImportDataType = 'knowledge' | 'playbooks' | 'skills';

/** インポート先のスコープ */
export type ImportScope = 'org' | 'enterprise';

export class ImportItemDto {
  @IsString()
  id: string; // local DB id

  @IsIn(['skip', 'overwrite', 'create'])
  action: ImportAction;
}

export class StartImportDto {
  @IsString()
  exportId: string;

  @IsIn(['knowledge', 'playbooks', 'skills'])
  type: ImportDataType;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ImportItemDto)
  items: ImportItemDto[];

  @IsOptional()
  @IsString()
  destApiKey?: string;

  /**
   * v3 API (cog_* キー) のときに使用する destination org ID。
   * destScope が 'org' のときは必須。
   */
  @IsOptional()
  @IsString()
  destOrgId?: string;

  /**
   * インポート先のスコープ。
   * 'org': destOrgId で指定した特定 organization にのみ作成
   * 'enterprise': Enterprise 全体共有として作成 (全 org に適用)
   * 未指定 (v1 APIキーの場合): v1 エンドポイントを使用
   */
  @IsOptional()
  @IsIn(['org', 'enterprise'])
  destScope?: ImportScope;
}
