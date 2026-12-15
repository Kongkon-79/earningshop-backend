import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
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

export class CreateOtherWorkDto {
  @ApiProperty({ example: 'ফেসবুক পেজ কাজ', description: 'Work name' })
  @IsString()
  @Matches(/\S/)
  @MaxLength(120)
  workName!: string;

  @ApiPropertyOptional({ example: 500, description: 'Amount withdrawn (BDT)' })
  @IsOptional()
  @Transform(toNumber)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10_000_000)
  claimedAmount?: number;

  @ApiPropertyOptional({ example: 'বিকাশে টাকা তুলেছি' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ApproveOtherWorkDto {
  @ApiProperty({ example: 500, description: 'Balance to add (BDT)' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(10_000_000)
  amount!: number;

  @ApiPropertyOptional({ example: 'স্ক্রিনশট যাচাই করা হয়েছে' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  adminNote?: string;
}

export class RejectOtherWorkDto {
  @ApiPropertyOptional({ example: 'স্ক্রিনশট পরিষ্কার নয়' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  adminNote?: string;
}
