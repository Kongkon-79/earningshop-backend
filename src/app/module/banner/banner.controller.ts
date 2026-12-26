import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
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
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { fileUpload } from 'src/app/helpers/fileUploder';
import pick from 'src/app/helpers/pick';
import AuthGuard from 'src/app/middlewares/auth.guard';
import { AdminPermissionService } from '../admin-permission/admin-permission.service';
import { BannerService } from './banner.service';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';

@ApiTags('Banners')
@Controller('banner')
export class BannerController {
  constructor(
    private readonly bannerService: BannerService,
    private readonly permissions: AdminPermissionService,
  ) {}

  /** Slider banners are edited from Platform Settings (settings.manage). */
  private requireManage(req: Request) {
    return this.permissions.requirePermission(req.user!.id, 'settings.manage');
  }

  @Post()
  @ApiOperation({ summary: 'Create a banner' })
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @UseInterceptors(FileInterceptor('image', fileUpload.uploadConfig))
  @HttpCode(HttpStatus.CREATED)
  async createBanner(
    @Req() req: Request,
    @Body() createBannerDto: CreateBannerDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    await this.requireManage(req);
    const result = await this.bannerService.CreateBanner(
      req.user!.id,
      createBannerDto,
      file,
    );

    return {
      message: 'Banner created successfully',
      data: result,
    };
  }

  @Get()
  @ApiOperation({ summary: 'Get all banners' })
  @ApiQuery({ name: 'searchTerm', required: false })
  @ApiQuery({ name: 'heading', required: false })
  @ApiQuery({ name: 'description', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  @ApiQuery({ name: 'placement', required: false, enum: ['home', 'dashboard'] })
  @HttpCode(HttpStatus.OK)
  async getAllBanners(@Req() req: Request) {
    const filters = pick(req.query, ['searchTerm', 'heading', 'description']);
    const options = pick(req.query, ['limit', 'page', 'sortBy', 'sortOrder']);
    const placement =
      req.query.placement === 'home' || req.query.placement === 'dashboard'
        ? req.query.placement
        : undefined;
    const result = await this.bannerService.getAllBanners(
      filters,
      options,
      placement,
    );

    return {
      message: 'Banners retrieved successfully',
      meta: result.meta,
      data: result.data,
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single banner' })
  @HttpCode(HttpStatus.OK)
  async getSingleBanner(@Param('id') id: string) {
    const result = await this.bannerService.getSingleBanner(id);
    return {
      message: 'Banner retrieved successfully',
      data: result,
    };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a banner' })
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @UseInterceptors(FileInterceptor('image', fileUpload.uploadConfig))
  @HttpCode(HttpStatus.OK)
  async updateBanner(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() updateBannerDto: UpdateBannerDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    await this.requireManage(req);
    const result = await this.bannerService.updateBanner(
      id,
      updateBannerDto,
      file,
    );
    return {
      message: 'Banner updated successfully',
      data: result,
    };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a banner' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @HttpCode(HttpStatus.OK)
  async deleteBanner(@Param('id') id: string, @Req() req: Request) {
    await this.requireManage(req);
    const result = await this.bannerService.deleteBanner(id);
    return {
      message: 'Banner deleted successfully',
      data: result,
    };
  }
}
