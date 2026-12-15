import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import pick from '../../helpers/pick';
import AuthGuard from '../../middlewares/auth.guard';
import { AdminPermissionService } from '../admin-permission/admin-permission.service';
import {
  AdjustWalletDto,
  CreateWithdrawalDto,
  PayWithdrawalDto,
  RejectWithdrawalDto,
} from './wallet.dto';
import { WalletService } from './wallet.service';

@ApiTags('Wallet')
@ApiBearerAuth('access-token')
@Controller('wallet')
export class WalletController {
  constructor(
    private readonly walletService: WalletService,
    private readonly permissions: AdminPermissionService,
  ) {}

  @Get('top-earners')
  @ApiOperation({ summary: 'Public top income leaderboard' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'period', required: false, enum: ['all', 'month'] })
  async getTopEarners(@Req() req: Request) {
    const { limit, period } = pick(req.query, ['limit', 'period']);
    return { data: await this.walletService.getTopEarners(limit, period) };
  }

  @Get('balance')
  @UseGuards(AuthGuard('user'))
  async getBalance(@Req() req: Request) {
    return { data: await this.walletService.getBalance(req.user!.id) };
  }

  @Get('balance/:userId')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiOperation({ summary: 'Get wallet balance of a specific user (admin)' })
  async getUserBalance(@Req() req: Request, @Param('userId') userId: string) {
    await this.permissions.requirePermission(req.user!.id, 'users.manage');
    return { data: await this.walletService.getUserBalance(userId) };
  }

  @Post('adjustments/:userId')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiOperation({ summary: 'Credit or debit a user wallet balance (admin)' })
  async adjustUserWallet(
    @Param('userId') userId: string,
    @Req() req: Request,
    @Body() dto: AdjustWalletDto,
  ) {
    await this.permissions.requirePermission(req.user!.id, 'users.manage');
    const result = await this.walletService.adjustUserWallet(
      userId,
      req.user!.id,
      dto,
    );
    return { message: 'Wallet adjusted successfully', data: result };
  }

  @Get('transactions')
  @UseGuards(AuthGuard('user'))
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getTransactions(@Req() req: Request) {
    const options = pick(req.query, ['page', 'limit']);
    return {
      data: await this.walletService.getTransactions(req.user!.id, options),
    };
  }

  @Get('transactions/all')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiOperation({ summary: 'Get wallet transactions across all users (admin)' })
  @ApiQuery({ name: 'userId', required: false, type: String })
  @ApiQuery({
    name: 'type',
    required: false,
    enum: [
      'all',
      'task_reward',
      'generation_commission',
      'withdrawal',
      'adjustment',
      'referral_income',
      'subadmin_income',
      'reselling_income',
      'other_work_income',
      'purchase_reward',
      'order_payment',
      'order_refund',
    ],
  })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getAllTransactions(@Req() req: Request) {
    await this.permissions.requirePermission(req.user!.id, 'reports.read');
    const filters = pick(req.query, ['userId', 'type']);
    const options = pick(req.query, ['page', 'limit']);
    return this.walletService.getAllTransactions(filters, options);
  }

  @Post('withdrawals')
  @UseGuards(AuthGuard('user'))
  async requestWithdrawal(
    @Req() req: Request,
    @Body() dto: CreateWithdrawalDto,
  ) {
    const result = await this.walletService.requestWithdrawal(
      req.user!.id,
      dto,
    );
    return { message: 'Withdrawal requested successfully', data: result };
  }

  @Get('withdrawals/me')
  @UseGuards(AuthGuard('user'))
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['all', 'pending', 'paid', 'rejected'],
  })
  async getMyWithdrawals(@Req() req: Request) {
    const options = pick(req.query, ['page', 'limit']);
    const { status = 'all' } = pick(req.query, ['status']);
    return this.walletService.getWithdrawals(options, status, req.user!.id);
  }

  @Get('withdrawals')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['all', 'pending', 'paid', 'rejected'],
  })
  async getAllWithdrawals(@Req() req: Request) {
    await this.permissions.requirePermission(
      req.user!.id,
      'withdrawals.manage',
    );
    const options = pick(req.query, ['page', 'limit']);
    const { status = 'pending' } = pick(req.query, ['status']);
    return this.walletService.getWithdrawals(options, status);
  }

  @Patch('withdrawals/:id/paid')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  async markPaid(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto: PayWithdrawalDto,
  ) {
    await this.permissions.requirePermission(
      req.user!.id,
      'withdrawals.manage',
    );
    return {
      data: await this.walletService.markPaid(
        id,
        req.user!.id,
        dto.paymentReference,
      ),
    };
  }

  @Patch('withdrawals/:id/reject')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  async rejectWithdrawal(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto?: RejectWithdrawalDto,
  ) {
    await this.permissions.requirePermission(
      req.user!.id,
      'withdrawals.manage',
    );
    return {
      data: await this.walletService.rejectWithdrawal(
        id,
        req.user!.id,
        dto?.note,
      ),
    };
  }
}
