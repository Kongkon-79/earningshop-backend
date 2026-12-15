import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import AuthGuard from 'src/app/middlewares/auth.guard';
import { AdminPermissionService } from './admin-permission.service';
import { CreateAdminPermissionDto } from './dto/create-admin-permission.dto';

@ApiTags('admin-permission')
@Controller('admin-permission')
export class AdminPermissionController {
  constructor(
    private readonly adminPermissionService: AdminPermissionService,
  ) {}

  @Get('me')
  @ApiOperation({ summary: 'Get my effective admin permissions' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @HttpCode(HttpStatus.OK)
  async getMyPermissions(@Req() req: Request) {
    const result = await this.adminPermissionService.getMyPermissions(
      req.user!.id,
    );
    return {
      message: 'Permissions retrieved successfully',
      data: result,
    };
  }

  @Get(':adminId')
  @ApiOperation({ summary: 'Get effective permissions for an admin' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('superadmin'))
  @HttpCode(HttpStatus.OK)
  async getAdminPermissions(@Param('adminId') adminId: string) {
    const result =
      await this.adminPermissionService.getAdminPermissions(adminId);
    return {
      message: 'Admin permissions retrieved successfully',
      data: result,
    };
  }

  @Post('/:adminId')
  @ApiOperation({ summary: 'add admin permisation' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('superadmin'))
  @HttpCode(HttpStatus.CREATED)
  async addAdminPermision(
    @Req() req: Request,
    @Param('adminId') adminId: string,
    @Body() createAdminPermissionDto: CreateAdminPermissionDto,
  ) {
    const result = await this.adminPermissionService.addPermisionAdmin(
      req.user!.id,
      adminId,
      createAdminPermissionDto,
    );
    return {
      message: 'Add admin permisation successfully',
      data: result,
    };
  }
}
