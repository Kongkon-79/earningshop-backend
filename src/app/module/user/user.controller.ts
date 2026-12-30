import {
  Controller,
  Get,
  Post,
  Body,
  UseInterceptors,
  HttpCode,
  HttpStatus,
  UseGuards,
  UploadedFile,
  Req,
  Param,
  Put,
  Patch,
  Delete,
} from '@nestjs/common';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { InviteAdminDto } from './dto/invite-admin.dto';
import { SetSubAdminDto } from './dto/set-sub-admin.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { fileUpload } from 'src/app/helpers/fileUploder';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import AuthGuard from 'src/app/middlewares/auth.guard';
import { AdminPermissionService } from '../admin-permission/admin-permission.service';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import pick from 'src/app/helpers/pick';

@ApiTags('User')
@Controller('user')
export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly permissions: AdminPermissionService,
  ) {}

  @Post('admin-invitations')
  @ApiOperation({
    summary:
      'Create an admin account and email its initial credentials (superadmin only)',
  })
  @ApiBearerAuth('access-token')
  @ApiBody({ type: InviteAdminDto })
  @UseGuards(AuthGuard('superadmin'))
  @HttpCode(HttpStatus.CREATED)
  async inviteAdmin(
    @Req() req: Request,
    @Body() inviteAdminDto: InviteAdminDto,
  ) {
    const result = await this.userService.inviteAdmin(
      inviteAdminDto,
      req.user!.id,
    );
    return {
      message: 'Admin account created and credentials emailed successfully',
      data: result,
    };
  }
  @Post()
  @ApiOperation({
    summary: 'create user',
  })
  @ApiBearerAuth('access-token')
  @ApiConsumes('multipart/form-data')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @UseInterceptors(FileInterceptor('profilePicture', fileUpload.uploadConfig))
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        fullName: { type: 'string', example: '' },
        email: { type: 'string', example: '' },
        password: { type: 'string', example: '' },
        role: {
          type: 'string',
          enum: ['user', 'admin'],
        },
        gender: {
          type: 'string',
          enum: ['male', 'female'],
        },
        phoneNumber: { type: 'string', example: '' },
        profilePicture: {
          type: 'string',
          format: 'binary',
        },
        dateOfBirth: {
          type: 'string',
          example: '',
        },
        country: {
          type: 'string',
          example: '',
        },
        city: {
          type: 'string',
          example: '',
        },
        address: {
          type: 'string',
          example: '',
        },
        verifiedForget: {
          type: 'boolean',
        },
        status: {
          type: 'string',
          enum: ['active', 'suspended'],
          example: '',
        },
        stripeAccountId: {
          type: 'string',
          example: '',
        },
      },
    },
  })
  @HttpCode(HttpStatus.CREATED)
  async createUser(
    @Req() req: Request,
    @Body() createUserDto: CreateUserDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    await this.permissions.requirePermission(req.user!.id, 'users.manage');
    const result = await this.userService.createUser(createUserDto, file);

    return {
      message: 'User created successfully',
      data: result,
    };
  }

  @Get()
  @ApiOperation({
    summary: 'Get the all user',
  })
  @ApiBearerAuth('access-token')
  @ApiQuery({
    name: 'searchTerm',
    required: false,
    type: String,
    example: '',
    description: 'Search by ',
  })
  @ApiQuery({
    name: 'fullName',
    required: false,
    type: String,
    example: '',
    description: 'Filter by exact fullName',
  })
  @ApiQuery({
    name: 'email',
    required: false,
    type: String,
    example: '',
    description: 'Filter by exact email value',
  })
  @ApiQuery({
    name: 'role',
    required: false,
    type: String,
    example: '',
    description: 'Filter by role value',
  })
  @ApiQuery({
    name: 'gender',
    required: false,
    type: String,
    example: '',
    description: 'Filter by gender value',
  })
  @ApiQuery({
    name: 'phoneNumber',
    required: false,
    type: String,
    example: '',
    description: 'Filter by phoneNumber value',
  })
  @ApiQuery({
    name: 'country',
    required: false,
    type: String,
    example: '',
    description: 'Filter by country value',
  })
  @ApiQuery({
    name: 'city',
    required: false,
    type: String,
    example: '',
    description: 'Filter by city value',
  })
  @ApiQuery({
    name: 'address',
    required: false,
    type: String,
    example: '',
    description: 'Filter by address value',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    type: String,
    example: '',
    description: 'Filter by status value',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    example: 1,
    description: 'Page number. Default is 1',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
    description: 'Items per page. Default is 10',
  })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    type: String,
    example: 'createdAt',
    description: 'Sort field. Default is createdAt',
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    enum: ['asc', 'desc'],
    example: 'desc',
    description: 'Sort order. Default is desc',
  })
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @HttpCode(HttpStatus.OK)
  async getAllUser(@Req() req: Request) {
    await this.permissions.requirePermission(req.user!.id, 'users.manage');
    const params = pick(req.query, [
      'searchTerm',
      'fullName',
      'email',
      'role',
      'gender',
      'phoneNumber',
      'country',
      'city',
      'address',
      'status',
    ]);
    const options = pick(req.query, ['limit', 'page', 'sortBy', 'sortOrder']);
    const result = await this.userService.getAllUser(params, options);

    return {
      message: 'User fetched successfully',
      meta: result.meta,
      data: result.data,
    };
  }

  @Get('profile')
  @ApiOperation({
    summary: 'Get the profile of the currently authenticated user',
  })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin', 'user'))
  @HttpCode(HttpStatus.OK)
  async getProfile(@Req() req: Request) {
    const user = await this.userService.getProfile(req.user!.id);
    return {
      message: 'User fetched successfully',
      data: user,
    };
  }

  @Put('profile')
  @ApiOperation({
    summary: 'Update the profile of the currently authenticated user',
  })
  @ApiBearerAuth('access-token')
  @ApiConsumes('multipart/form-data')
  @UseGuards(AuthGuard('admin', 'superadmin', 'user'))
  @UseInterceptors(FileInterceptor('profilePicture', fileUpload.uploadConfig))
  @ApiBody({ type: UpdateUserDto })
  @HttpCode(HttpStatus.OK)
  async updateProfile(
    @Req() req: Request,
    @Body() updateUserDto: UpdateUserDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const result = await this.userService.updateMyProfile(
      req.user!.id,
      updateUserDto,
      file,
    );
    return {
      message: 'User updated successfully',
      data: result,
    };
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get single user by id',
  })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiQuery({
    name: 'id',
    required: true,
    type: String,
    example: '',
    description: 'User id',
  })
  @HttpCode(HttpStatus.OK)
  async getSingleUser(@Req() req: Request, @Param('id') id: string) {
    await this.permissions.requirePermission(req.user!.id, 'users.manage');
    const result = await this.userService.getSingleUser(id);

    return {
      message: 'User fetched successfully',
      data: result,
    };
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Update user by id',
  })
  @ApiBearerAuth('access-token')
  @ApiConsumes('multipart/form-data')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @UseInterceptors(FileInterceptor('profilePicture', fileUpload.uploadConfig))
  @ApiBody({ type: UpdateUserDto })
  @HttpCode(HttpStatus.OK)
  async updateUser(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    await this.permissions.requirePermission(req.user!.id, 'users.manage');
    const result = await this.userService.updateUser(id, updateUserDto, file);

    return {
      message: 'User updated successfully',
      data: result,
    };
  }

  @Patch(':id/make-admin')
  @ApiOperation({
    summary: 'Turn an existing active member into an admin (superadmin only)',
  })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('superadmin'))
  @HttpCode(HttpStatus.OK)
  async promoteToAdmin(@Req() req: Request, @Param('id') id: string) {
    const result = await this.userService.promoteToAdmin(id, req.user!.id);
    return { message: 'User is now an admin', data: result };
  }

  @Patch(':id/sub-admin')
  @ApiOperation({ summary: 'Make / remove a user as sub-admin (admin)' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiBody({
    schema: {
      type: 'object',
      required: ['isSubAdmin'],
      properties: { isSubAdmin: { type: 'boolean', example: true } },
    },
  })
  @HttpCode(HttpStatus.OK)
  async setSubAdmin(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: SetSubAdminDto,
  ) {
    await this.permissions.requirePermission(req.user!.id, 'users.manage');
    const result = await this.userService.setSubAdmin(id, body.isSubAdmin);
    return {
      message: body.isSubAdmin
        ? 'User is now a sub-admin'
        : 'Sub-admin role removed',
      data: result,
    };
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete user by id',
  })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiQuery({
    name: 'id',
    required: true,
    type: String,
    example: '',
    description: 'User id',
  })
  @HttpCode(HttpStatus.OK)
  async deleteUser(@Req() req: Request, @Param('id') id: string) {
    await this.permissions.requirePermission(req.user!.id, 'users.manage');
    const result = await this.userService.deleteUser(id);

    return {
      message: 'User deleted successfully',
      data: result,
    };
  }
}
