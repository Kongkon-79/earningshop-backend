import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const toNumber = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

export class SubmitTaskDto {
  @ApiPropertyOptional({ example: 'https://facebook.com/profile' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  walletAddress?: string;

  @ApiPropertyOptional({
    example: 500,
    description: 'Withdrawn amount (BDT) for permanent work',
  })
  @IsOptional()
  @Transform(toNumber)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(10_000_000)
  claimedAmount?: number;

  @ApiPropertyOptional({ example: 'বিকাশে টাকা তুলেছি' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ResubmitTaskDto {
  @ApiPropertyOptional({
    example: 500,
    description: 'Updated withdrawn amount (BDT) for permanent work',
  })
  @IsOptional()
  @Transform(toNumber)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(10_000_000)
  claimedAmount?: number;

  @ApiPropertyOptional({ example: 'নতুন স্ক্রিনশট দিয়েছি' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ApproveTaskSubmissionDto {
  @ApiPropertyOptional({
    example: 500,
    description: 'Verified amount (BDT) to credit to user wallet',
  })
  @IsOptional()
  @Transform(toNumber)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(10_000_000)
  amount?: number;

  @ApiPropertyOptional({
    example: 'স্ক্রিনশট যাচাই করে ব্যালেন্সে যোগ করা হয়েছে',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
