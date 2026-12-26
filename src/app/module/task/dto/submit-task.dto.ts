import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

/** Payout methods for a permanent কাজ withdraw. */
export const WORK_PAYOUT_METHODS = ['bkash', 'nagad', 'rocket'] as const;
const BD_MOBILE = /^(?:\+?88)?01[0-9]{9}$/;

const toNumber = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

export class SubmitTaskDto {
  @ApiPropertyOptional({
    enum: WORK_PAYOUT_METHODS,
    description: 'Permanent work: payout method (required for work)',
  })
  @IsOptional()
  @IsIn(WORK_PAYOUT_METHODS)
  paymentMethod?: string;

  @ApiPropertyOptional({
    example: '01710000000',
    description: 'Permanent work: payout mobile number (required for work)',
  })
  @IsOptional()
  @IsString()
  @Matches(BD_MOBILE, { message: 'Invalid mobile number' })
  phoneNumber?: string;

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
  @ApiPropertyOptional({ enum: WORK_PAYOUT_METHODS })
  @IsOptional()
  @IsIn(WORK_PAYOUT_METHODS)
  paymentMethod?: string;

  @ApiPropertyOptional({ example: '01710000000' })
  @IsOptional()
  @IsString()
  @Matches(BD_MOBILE, { message: 'Invalid mobile number' })
  phoneNumber?: string;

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
