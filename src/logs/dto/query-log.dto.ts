import { IsOptional, IsString, IsDateString } from 'class-validator';

export class QueryLogDto {
  @IsOptional()
  @IsString()
  source_s?: string;

  @IsOptional()
  @IsString()
  input_s?: string;

  @IsOptional()
  @IsString()
  output_s?: string;

  @IsOptional()
  @IsString()
  error_s?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  size?: string;
}