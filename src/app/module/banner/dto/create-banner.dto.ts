import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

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
}
