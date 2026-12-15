import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsMongoId,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  PACKAGE_PAYMENT_METHODS,
  type PackagePaymentMethod,
} from '../entities/package-purchase.entity';

export class CreatePackagePurchaseDto {
  @ApiProperty({ example: '6afe9dc464d058c4cdd58b3f' })
  @IsMongoId()
  packageId!: string;

  @ApiProperty({ enum: PACKAGE_PAYMENT_METHODS, example: 'bkash' })
  @IsIn(PACKAGE_PAYMENT_METHODS)
  paymentMethod!: PackagePaymentMethod;

  @ApiPropertyOptional({ example: '01710000000' })
  @ValidateIf((o: CreatePackagePurchaseDto) => o.paymentMethod !== 'cod')
  @IsString()
  @Matches(/\S/)
  senderPhone?: string;

  @ApiPropertyOptional({ example: 'A1B2C3D4E5' })
  @ValidateIf((o: CreatePackagePurchaseDto) => o.paymentMethod !== 'cod')
  @IsString()
  @Matches(/\S/)
  transactionId?: string;

  @ApiPropertyOptional({
    example: 'Please call before delivery or verify quickly.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RejectPackagePurchaseDto {
  @ApiPropertyOptional({ example: 'Transaction ID could not be verified' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
