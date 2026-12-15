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
  ApproveOtherWorkDto,
  CreateOtherWorkDto,
  RejectOtherWorkDto,
} from './other-work.dto';
import { OtherWorkService } from './other-work.service';

const PERMISSION = 'otherwork.manage';

@ApiTags('Other work')
@ApiBearerAuth('access-token')
@Controller('other-work')
export class OtherWorkController {
  constructor(
    private readonly otherWork: OtherWorkService,
    private readonly permissions: AdminPermissionService,
  ) {}

  @Post()
  @UseGuards(AuthGuard('user'))
  @ApiOperation({ summary: 'Submit other-work income (screenshot)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['workName', 'screenshot'],
      properties: {
        workName: { type: 'string' },
        claimedAmount: { type: 'number' },
        note: { type: 'string' },
        screenshot: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('screenshot', fileUpload.uploadConfig))
  async submit(
    @Req() req: Request,
    @Body() dto: CreateOtherWorkDto,
    @UploadedFile() screenshot?: Express.Multer.File,
  ) {
    return {
      message: 'Submitted successfully',
      data: await this.otherWork.submit(req.user!.id, dto, screenshot),
    };
  }

  @Get('me')
  @UseGuards(AuthGuard('user'))
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async mine(@Req() req: Request) {
    const options = pick(req.query, ['page', 'limit']);
    return this.otherWork.list(options, 'all', req.user!.id);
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
    await this.permissions.requirePermission(req.user!.id, PERMISSION);
    const options = pick(req.query, ['page', 'limit']);
    const { status = 'pending' } = pick(req.query, ['status']);
    return this.otherWork.list(options, status);
  }

  @Patch(':id/approve')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiOperation({ summary: 'Approve and add the amount to the balance' })
  async approve(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto: ApproveOtherWorkDto,
  ) {
    await this.permissions.requirePermission(req.user!.id, PERMISSION);
    return {
      message: 'Approved and balance added',
      data: await this.otherWork.approve(id, req.user!.id, dto),
    };
  }

  @Patch(':id/reject')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  async reject(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto?: RejectOtherWorkDto,
  ) {
    await this.permissions.requirePermission(req.user!.id, PERMISSION);
    return {
      message: 'Rejected',
      data: await this.otherWork.reject(id, req.user!.id, dto),
    };
  }
}
