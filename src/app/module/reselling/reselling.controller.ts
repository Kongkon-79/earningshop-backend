import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { fileUpload } from '../../helpers/fileUploder';
import pick from '../../helpers/pick';
import AuthGuard from '../../middlewares/auth.guard';
import { AdminPermissionService } from '../admin-permission/admin-permission.service';
import {
  ApproveResellDto,
  CreateResellDto,
  RejectResellDto,
} from './reselling.dto';
import { ResellingService } from './reselling.service';

@ApiTags('Reselling')
@ApiBearerAuth('access-token')
@Controller('reselling')
export class ResellingController {
  constructor(
    private readonly reselling: ResellingService,
    private readonly permissions: AdminPermissionService,
  ) {}

  @Post()
  @UseGuards(AuthGuard('user'))
  @ApiOperation({
    summary: 'Submit a reselling sale (product code + screenshot)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['productCode', 'screenshot'],
      properties: {
        productCode: { type: 'string', example: 'BP-101' },
        quantity: { type: 'number', example: 1 },
        customerName: { type: 'string' },
        customerPhone: { type: 'string' },
        customerAddress: { type: 'string' },
        note: { type: 'string' },
        screenshot: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('screenshot', fileUpload.uploadConfig))
  async submit(
    @Req() req: Request,
    @Body() dto: CreateResellDto,
    @UploadedFile() screenshot?: Express.Multer.File,
  ) {
    return {
      message: 'Reselling submitted successfully',
      data: await this.reselling.submit(req.user!.id, dto, screenshot),
    };
  }

  @Get('me')
  @UseGuards(AuthGuard('user'))
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async mine(@Req() req: Request) {
    const options = pick(req.query, ['page', 'limit']);
    const { status = 'all' } = pick(req.query, ['status']);
    return this.reselling.list(options, status, req.user!.id);
  }

  @Get()
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['all', 'pending', 'approved', 'rejected'],
  })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async all(@Req() req: Request) {
    await this.permissions.requirePermission(req.user!.id, 'reselling.manage');
    const options = pick(req.query, ['page', 'limit']);
    const { status = 'pending' } = pick(req.query, ['status']);
    return this.reselling.list(options, status);
  }

  @Patch(':id/approve')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiOperation({ summary: 'Confirm sale and credit reselling income' })
  async approve(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto: ApproveResellDto,
  ) {
    await this.permissions.requirePermission(req.user!.id, 'reselling.manage');
    return {
      message: 'Reselling approved and income credited',
      data: await this.reselling.approve(id, req.user!.id, dto),
    };
  }

  @Patch(':id/reject')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  async reject(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto?: RejectResellDto,
  ) {
    await this.permissions.requirePermission(req.user!.id, 'reselling.manage');
    return {
      message: 'Reselling rejected',
      data: await this.reselling.reject(id, req.user!.id, dto),
    };
  }
}
