import { IsIn, IsNumberString, IsOptional, IsString } from 'class-validator';

export type PreviewDataType = 'sessions' | 'knowledge' | 'playbooks' | 'skills';

export class PreviewQueryDto {
  @IsIn(['sessions', 'knowledge', 'playbooks', 'skills'])
  type: PreviewDataType;

  @IsOptional()
  @IsNumberString()
  page?: string;

  @IsOptional()
  @IsNumberString()
  limit?: string;

  @IsOptional()
  @IsString()
  search?: string;
}
