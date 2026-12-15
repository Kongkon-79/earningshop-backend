import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const toNumber = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

export class CreateResellDto {
  @ApiProperty({ example: 'BP-101', description: 'Product code or product ID' })
  @IsString()
  @Matches(/\S/)
  @MaxLength(60)
  productCode!: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Transform(toNumber)
  @IsInt()
  @Min(1)
  @Max(1000)
  quantity?: number;

  @ApiPropertyOptional({ example: 'Karim' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  customerName?: string;

  @ApiPropertyOptional({ example: '01700000000' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  customerPhone?: string;

  @ApiPropertyOptional({ example: 'Mirpur, Dhaka' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  customerAddress?: string;

  @ApiPropertyOptional({ example: 'Facebook page sale' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ApproveResellDto {
  @ApiProperty({ example: 50, description: 'Income to credit (BDT)' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(10_000_000)
  rewardAmount!: number;

  @ApiPropertyOptional({ example: 'Parcel delivered' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  adminNote?: string;
}

export class RejectResellDto {
  @ApiPropertyOptional({ example: 'Sale could not be confirmed' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  adminNote?: string;
}
