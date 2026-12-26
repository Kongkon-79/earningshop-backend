import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import {
  BANNER_PLACEMENTS,
  type BannerPlacement,
} from '../entities/banner.entity';

export class CreateBannerDto {
  @ApiPropertyOptional({ type: 'string', format: 'binary' })
  @IsOptional()
  @IsString()
  image?: string;

  @ApiPropertyOptional({ example: 'Welcome to Our Platform' })
  @IsOptional()
  @IsString()
  heading?: string;

  @ApiPropertyOptional({
    example: 'Join our community and enjoy exclusive benefits.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    enum: BANNER_PLACEMENTS,
    default: 'dashboard',
    description: 'home = website homepage, dashboard = member dashboard',
  })
  @IsOptional()
  @IsIn(BANNER_PLACEMENTS)
  placement?: BannerPlacement;
}
