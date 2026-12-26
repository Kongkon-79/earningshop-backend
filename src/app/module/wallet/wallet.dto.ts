import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ADJUSTMENT_TYPES,
  WITHDRAWAL_METHODS,
  USER_WITHDRAWAL_SOURCES,
  type AdjustmentType,
  type UserWithdrawalSource,
} from './wallet.entity';

export class CreateWithdrawalDto {
  @ApiProperty({ example: 20, minimum: 0.01 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(Number.MAX_SAFE_INTEGER / 100)
  amount!: number;

  @ApiProperty({ enum: WITHDRAWAL_METHODS, example: 'bkash' })
  @IsIn(WITHDRAWAL_METHODS)
  paymentMethod!: string;

  @ApiProperty({ example: '01710000000' })
  @IsString()
  @Matches(/^(?:\+?88)?01[0-9]{9}$/)
  phoneNumber!: string;

  @ApiPropertyOptional({
    enum: USER_WITHDRAWAL_SOURCES,
    default: 'main',
    description: 'main = income balance, token = shopping token balance',
  })
  @IsOptional()
  @IsIn(USER_WITHDRAWAL_SOURCES)
  source?: UserWithdrawalSource;
}

export class PayWithdrawalDto {
  @ApiProperty({ example: 'PAYOUTABC123' })
  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  paymentReference!: string;
}

export class RejectWithdrawalDto {
  @ApiPropertyOptional({ example: 'Payment details could not be verified' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class AdjustWalletDto {
  @ApiProperty({ enum: ADJUSTMENT_TYPES, example: 'credit' })
  @IsIn(ADJUSTMENT_TYPES)
  type!: AdjustmentType;

  @ApiProperty({ example: 50, minimum: 0.01 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(Number.MAX_SAFE_INTEGER / 100)
  amount!: number;

  @ApiPropertyOptional({ example: 'Manual bonus adjustment by admin' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
