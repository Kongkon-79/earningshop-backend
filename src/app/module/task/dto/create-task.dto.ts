import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { TASK_KINDS, type TaskKind } from '../entities/task.entity';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateTaskDto {
  @ApiProperty({ example: 'Product video review' })
  @IsString()
  title!: string;

  @ApiProperty({ example: 'Watch the product video and write a review.' })
  @IsString()
  description!: string;

  @ApiProperty({ example: 'Submit your review with a screenshot.' })
  @IsString()
  instructions!: string;

  @ApiProperty({ example: 20 })
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() !== '' ? Number(value) : value,
  )
  @IsNumber()
  @Min(0)
  reward!: number;

  @ApiPropertyOptional({
    enum: TASK_KINDS,
    default: 'task',
    description: 'task = has a deadline, work = permanent (no deadline)',
  })
  @IsOptional()
  @IsIn(TASK_KINDS)
  kind?: TaskKind;

  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    example: '2026-11-30T23:59:59+06:00',
    description: 'Required when kind is task',
  })
  @ValidateIf((dto: CreateTaskDto) => dto.kind !== 'work')
  @IsDateString({ strict: true })
  deadlineAt?: string;

  @ApiPropertyOptional({ type: 'string', format: 'binary' })
  @ValidateIf((_dto, value) => value !== undefined)
  @IsString()
  image?: string;

  @ApiPropertyOptional({ type: 'string' })
  @IsString()
  @IsUrl()
  @IsOptional()
  videoUrl?: string;

  @ApiPropertyOptional({ type: 'string' })
  @IsString()
  @IsUrl()
  @IsOptional()
  url?: string;

  @ApiPropertyOptional({
    example: '01700000000',
    description: 'Withdraw wallet number shown to members ("" clears it)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  walletNumber?: string;

  @ApiPropertyOptional({
    example: 1010,
    description: 'How many members may take it; 0 or empty = no limit',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string'
      ? value.trim() === ''
        ? 0
        : Number(value)
      : value,
  )
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  quantity?: number;

  @ApiPropertyOptional({ example: 'active', default: 'active' })
  @ValidateIf((_dto, value) => value !== undefined)
  @IsString()
  status?: string;
}
