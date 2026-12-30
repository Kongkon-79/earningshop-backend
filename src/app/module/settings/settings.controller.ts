import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import AuthGuard from '../../middlewares/auth.guard';
import { AdminPermissionService } from '../admin-permission/admin-permission.service';
import { UpdateSettingsDto } from './settings.dto';
import { SettingsService } from './settings.service';

@ApiTags('Settings')
@Controller('settings')
export class SettingsController {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly permissions: AdminPermissionService,
  ) {}

  @Get('public')
  @ApiOperation({
    summary: 'Public settings: service charge, reward rate, notice board',
  })
  async getPublic() {
    return { data: await this.settingsService.getPublic() };
  }

  @Get()
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiOperation({ summary: 'Get all platform settings (admin)' })
  async get(@Req() req: Request) {
    await this.permissions.requirePermission(req.user!.id, 'settings.manage');
    return { data: await this.settingsService.get() };
  }

  @Patch()
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiOperation({ summary: 'Update platform settings (super admin)' })
  async update(@Req() req: Request, @Body() dto: UpdateSettingsDto) {
    await this.permissions.requirePermission(req.user!.id, 'settings.manage');
    // Charge / reward percentages are super-admin only; admins with
    // settings.manage can still edit the notice board and min withdrawal
    // (income and token minimums).
    // Payment receiving numbers are super-admin only too.
    const rateFields = [
      dto.serviceChargeRate,
      dto.tokenWithdrawChargeRate,
      dto.purchaseRewardRate,
      dto.resellCommissionRate,
      dto.bkashNumber,
      dto.nagadNumber,
      dto.rocketNumber,
    ];
    if (
      req.user!.role !== 'superadmin' &&
      rateFields.some((value) => value !== undefined)
    ) {
      throw new ForbiddenException(
        'Only the super admin can change charge percentages or payment numbers',
      );
    }
    return {
      message: 'Settings updated successfully',
      data: await this.settingsService.update(dto),
    };
  }
}
