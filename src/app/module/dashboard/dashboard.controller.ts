import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import AuthGuard from '../../middlewares/auth.guard';
import { AdminPermissionService } from '../admin-permission/admin-permission.service';
import { DashboardService } from './dashboard.service';

@ApiTags('Admin Dashboard')
@ApiBearerAuth('access-token')
@UseGuards(AuthGuard('admin', 'superadmin'))
@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly permissions: AdminPermissionService,
  ) {}

  @Get('overview')
  async getOverview(@Req() req: Request) {
    await this.permissions.requirePermission(req.user!.id, 'dashboard.read');
    return { data: await this.dashboardService.getOverview() };
  }

  @Get('reports')
  async getReport(@Req() req: Request) {
    await this.permissions.requirePermission(req.user!.id, 'reports.read');
    return { data: await this.dashboardService.getReport() };
  }
}
