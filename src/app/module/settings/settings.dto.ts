import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Empty string clears the number; otherwise digits with optional +, - or spaces. */
const PAYMENT_NUMBER = /^$|^\+?[0-9][0-9\s-]{6,19}$/;

export class UpdateSettingsDto {
  @ApiPropertyOptional({ example: 7, description: 'Service charge %' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  serviceChargeRate?: number;

  @ApiPropertyOptional({
    example: 7,
    description: 'Token withdraw charge % (super admin only)',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  tokenWithdrawChargeRate?: number;

  @ApiPropertyOptional({
    example: 2,
    description: 'Purchase reward (token) % for permanent members',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  purchaseRewardRate?: number;

  @ApiPropertyOptional({
    example: 30,
    description:
      'Reselling commission % of product profit (used when a product has no fixed commission)',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  resellCommissionRate?: number;

  @ApiPropertyOptional({ example: 50, description: 'Minimum withdrawal BDT' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  minWithdrawal?: number;

  @ApiPropertyOptional({
    example: 50,
    description: 'Minimum token withdrawal BDT (admin or super admin)',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  tokenMinWithdrawal?: number;

  @ApiPropertyOptional({ example: 'জরুরি নোটিশ' })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  noticeTitle?: string;

  @ApiPropertyOptional({ example: 'আগামী শুক্রবার উইথড্র বন্ধ থাকবে।' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  noticeText?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  noticeActive?: boolean;

  @ApiPropertyOptional({
    example: '01700000000',
    description: 'bKash number (super admin only)',
  })
  @IsOptional()
  @IsString()
  @Matches(PAYMENT_NUMBER, { message: 'Invalid bKash number' })
  bkashNumber?: string;

  @ApiPropertyOptional({
    example: '01700000000',
    description: 'Nagad number (super admin only)',
  })
  @IsOptional()
  @IsString()
  @Matches(PAYMENT_NUMBER, { message: 'Invalid Nagad number' })
  nagadNumber?: string;

  @ApiPropertyOptional({
    example: '017000000001',
    description: 'Rocket number (super admin only)',
  })
  @IsOptional()
  @IsString()
  @Matches(PAYMENT_NUMBER, { message: 'Invalid Rocket number' })
  rocketNumber?: string;
}
