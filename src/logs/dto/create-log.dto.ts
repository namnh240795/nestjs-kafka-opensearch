import { IsString, IsOptional } from 'class-validator';

export class CreateLogDto {
  @IsString()
  source_s!: string;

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
  @IsString()
  exception_s?: string;
}