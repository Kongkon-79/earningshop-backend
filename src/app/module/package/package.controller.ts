import {
  Body,
  Controller,
  Delete,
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
import { CreatePackageDto } from './dto/create-package.dto';
import {
  CreatePackagePurchaseDto,
  RejectPackagePurchaseDto,
} from './dto/create-package-purchase.dto';
import { UpdatePackageDto } from './dto/update-package.dto';
import { PackageService } from './package.service';

@ApiTags('Packages')
@ApiBearerAuth('access-token')
@Controller('package')
export class PackageController {
  constructor(
    private readonly packageService: PackageService,
    private readonly permissions: AdminPermissionService,
  ) {}

  @Post()
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiOperation({ summary: 'Create a package' })
  async createPackage(@Req() req: Request, @Body() dto: CreatePackageDto) {
    const userId = req.user!.id;
    await this.permissions.requirePermission(userId, 'packages.manage');
    const result = await this.packageService.createPackage(userId, dto);
    return { message: 'Package created successfully', data: result };
  }

  @Get()
  @ApiQuery({
    name: 'name',
    required: false,
  })
  @ApiQuery({
    name: 'description',
    required: false,
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['active', 'inactive'],
  })
  @ApiQuery({
    name: 'searchTram',
    required: false,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
  })
  @ApiQuery({
    name: 'page',
    required: false,
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
  })
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiOperation({ summary: 'Get all packages' })
  async getAllPackages(@Req() req: Request) {
    await this.permissions.requirePermission(req.user!.id, 'packages.manage');
    const filters = pick(req.query, [
      'searchTram',
      'name',
      'description',
      'status',
    ]);
    const options = pick(req.query, ['limit', 'page', 'sortBy', 'sortOrder']);
    const result = await this.packageService.getAllPackages(filters, options);
    return {
      message: 'Packages retrieved successfully',
      meta: result.meta,
      data: result.data,
    };
  }

  @Get('public')
  @ApiQuery({ name: 'name', required: false })
  @ApiQuery({ name: 'description', required: false })
  @ApiQuery({ name: 'searchTram', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'sortBy', required: false })
  @ApiQuery({ name: 'sortOrder', required: false })
  @ApiOperation({ summary: 'Get public active packages for website home' })
  async getPublicPackages(@Req() req: Request) {
    const filters = pick(req.query, ['searchTram', 'name', 'description']);
    const options = pick(req.query, ['limit', 'page', 'sortBy', 'sortOrder']);
    const result = await this.packageService.getAvailablePackages(
      filters,
      options,
    );
    return {
      message: 'Active packages retrieved successfully',
      meta: result.meta,
      data: result.data,
    };
  }

  @Get('available')
  @ApiQuery({
    name: 'name',
    required: false,
  })
  @ApiQuery({
    name: 'description',
    required: false,
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['active', 'inactive'],
  })
  @ApiQuery({
    name: 'searchTram',
    required: false,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
  })
  @ApiQuery({
    name: 'page',
    required: false,
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
  })
  @UseGuards(AuthGuard('user'))
  @ApiOperation({ summary: 'Get active packages' })
  async getAvailablePackages(@Req() req: Request) {
    const filters = pick(req.query, [
      'searchTram',
      'name',
      'description',
      'status',
    ]);
    const options = pick(req.query, ['limit', 'page', 'sortBy', 'sortOrder']);
    const result = await this.packageService.getAvailablePackages(
      filters,
      options,
    );
    return {
      message: 'Active packages retrieved successfully',
      meta: result.meta,
      data: result.data,
    };
  }

  @Post('purchases')
  @UseGuards(AuthGuard('user'))
  @ApiOperation({ summary: 'Submit package payment details' })
  async createPurchase(
    @Req() req: Request,
    @Body() dto: CreatePackagePurchaseDto,
  ) {
    const result = await this.packageService.createPurchase(req.user!.id, dto);
    return { message: 'Package purchase submitted successfully', data: result };
  }

  @Get('purchases/me')
  @UseGuards(AuthGuard('user'))
  @ApiOperation({ summary: 'Get my package purchases' })
  async getMyPurchases(@Req() req: Request) {
    const result = await this.packageService.getMyPurchases(req.user!.id);
    return {
      message: 'Your package purchases retrieved successfully',
      data: result,
    };
  }

  @Get('purchases/sub-admin')
  @UseGuards(AuthGuard('user'))
  @ApiOperation({
    summary: 'Sub-admin: pending package purchases in my downline',
  })
  async getSubAdminPurchases(@Req() req: Request) {
    return {
      message: 'Pending downline purchases retrieved successfully',
      data: await this.packageService.getSubAdminPendingPurchases(req.user!.id),
    };
  }

  @Get('sub-admin/summary')
  @UseGuards(AuthGuard('user'))
  @ApiOperation({ summary: 'Sub-admin: my bonus total and recent bonuses' })
  async getSubAdminSummary(@Req() req: Request) {
    return {
      message: 'Sub-admin summary retrieved successfully',
      data: await this.packageService.getSubAdminSummary(req.user!.id),
    };
  }

  @Patch('purchases/:id/sub-admin-approve')
  @UseGuards(AuthGuard('user'))
  @ApiOperation({ summary: 'Sub-admin: activate a downline package purchase' })
  async approveBySubAdmin(@Param('id') id: string, @Req() req: Request) {
    return {
      message: 'Package purchase activated successfully',
      data: await this.packageService.approvePurchaseBySubAdmin(
        id,
        req.user!.id,
      ),
    };
  }

  @Get('profit')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiOperation({ summary: 'Package income distribution & company profit' })
  async getProfit(@Req() req: Request) {
    await this.permissions.requirePermission(req.user!.id, 'reports.read');
    return { data: await this.packageService.getProfitSummary() };
  }

  @Get('purchases')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiOperation({ summary: 'Get package purchases for review' })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['pending', 'active', 'rejected', 'all'],
  })
  async getAllPurchases(@Req() req: Request) {
    await this.permissions.requirePermission(req.user!.id, 'packages.manage');
    const { status = 'pending' } = pick(req.query, ['status']);
    const result = await this.packageService.getAllPurchases(status);
    return {
      message: 'Package purchases retrieved successfully',
      data: result,
    };
  }

  @Patch('purchases/:id/approve')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiOperation({ summary: 'Verify payment and activate a package purchase' })
  async approvePurchase(@Param('id') id: string, @Req() req: Request) {
    const userId = req.user!.id;
    await this.permissions.requirePermission(userId, 'packages.manage');
    const result = await this.packageService.approvePurchase(id, userId);
    return { message: 'Package purchase activated successfully', data: result };
  }

  @Patch(':id')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiOperation({ summary: 'Update a package' })
  async updatePackage(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto: UpdatePackageDto,
  ) {
    await this.permissions.requirePermission(req.user!.id, 'packages.manage');
    return {
      message: 'Package updated successfully',
      data: await this.packageService.updatePackage(id, dto),
    };
  }

  @Delete(':id')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiOperation({ summary: 'Permanently delete a package' })
  async deletePackage(@Param('id') id: string, @Req() req: Request) {
    await this.permissions.requirePermission(req.user!.id, 'packages.manage');
    const result = await this.packageService.deletePackage(id);
    return { message: 'Package deleted successfully', data: result };
  }

  @Patch('purchases/:id/reject')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  async rejectPurchase(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto?: RejectPackagePurchaseDto,
  ) {
    await this.permissions.requirePermission(req.user!.id, 'packages.manage');
    return {
      data: await this.packageService.rejectPurchase(
        id,
        req.user!.id,
        dto?.note,
      ),
    };
  }
}
