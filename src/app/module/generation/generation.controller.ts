import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import AuthGuard from '../../middlewares/auth.guard';
import { GenerationService } from './generation.service';

@ApiTags('Generations')
@ApiBearerAuth('access-token')
@UseGuards(AuthGuard('user', 'admin', 'superadmin'))
@Controller('generations')
export class GenerationController {
  constructor(private readonly generationService: GenerationService) {}

  @Get('tree')
  @ApiOperation({ summary: 'Get my five referral generations' })
  async getTree(@Req() req: Request) {
    const result = await this.generationService.getTree(req.user!.id);
    return { message: 'Generation tree retrieved successfully', data: result };
  }

  @Get('summary')
  @ApiOperation({ summary: 'Count members in each generation' })
  async getSummary(@Req() req: Request) {
    const result = await this.generationService.getSummary(req.user!.id);
    return {
      message: 'Generation summary retrieved successfully',
      data: result,
    };
  }

  @Get('level/:level')
  @ApiOperation({ summary: 'Get members of a single generation' })
  @ApiParam({
    name: 'level',
    schema: { type: 'integer', minimum: 1, maximum: 5 },
    example: 1,
  })
  async getLevel(
    @Param('level', ParseIntPipe) level: number,
    @Req() req: Request,
  ) {
    const result = await this.generationService.getLevel(req.user!.id, level);
    return {
      message: 'Generation members retrieved successfully',
      data: result,
    };
  }
}
