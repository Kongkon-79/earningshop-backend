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
import { RejectTaskSubmissionDto } from './dto/reject-task-submission.dto';
import {
  ApproveTaskSubmissionDto,
  ResubmitTaskDto,
  SubmitTaskDto,
} from './dto/submit-task.dto';
import { TaskSubmissionService } from './task-submission.service';

@ApiTags('Task Submissions')
@Controller('task')
export class TaskSubmissionController {
  constructor(
    private readonly submissions: TaskSubmissionService,
    private readonly permissions: AdminPermissionService,
  ) {}

  private readSearchParams(query: Request['query']) {
    const params = pick(query, ['searchTerm', 'status']);
    if (!params.searchTerm && typeof query.searchTram === 'string') {
      params.searchTerm = query.searchTram;
    }
    return params;
  }

  @Get('available')
  @ApiOperation({ summary: 'Available tasks' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String })
  @ApiQuery({ name: 'sortOrder', required: false, type: String })
  @ApiQuery({ name: 'searchTerm', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'kind', required: false, enum: ['task', 'work'] })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('user'))
  @HttpCode(HttpStatus.OK)
  async getAvailableTasks(@Req() req: Request) {
    const params = this.readSearchParams(req.query);
    const options = pick(req.query, ['page', 'limit', 'sortBy', 'sortOrder']);
    const result = await this.submissions.availableTasks(
      params,
      options,
      req.user!.id,
      req.query.kind,
    );
    return {
      message: 'Available tasks retrieved successfully',
      meta: result.meta,
      data: result.data,
    };
  }

  @Post(':id/submissions')
  @ApiOperation({ summary: 'Submit a task or permanent work withdraw proof' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('user'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['image'],
      properties: {
        image: { type: 'string', format: 'binary' },
        walletAddress: { type: 'string', example: '01700000000' },
        claimedAmount: { type: 'number', example: 500 },
        note: { type: 'string', example: 'বিকাশে টাকা তুলেছি' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('image', fileUpload.uploadConfig))
  @HttpCode(HttpStatus.OK)
  async submitTask(
    @Param('id') id: string,
    @Req() req: Request,
    @UploadedFile()
    image: Express.Multer.File,
    @Body() dto?: SubmitTaskDto,
  ) {
    const result = await this.submissions.submit(id, req.user!.id, image, dto);
    return { message: 'Task submitted successfully', data: result };
  }

  @Get('submissions')
  @ApiOperation({ summary: 'Get all submissions' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @ApiQuery({ name: 'searchTerm', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String })
  @ApiQuery({ name: 'sortOrder', required: false, type: String })
  @ApiQuery({ name: 'kind', required: false, enum: ['task', 'work'] })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['pending', 'approved', 'rejected', 'all'],
  })
  @HttpCode(HttpStatus.OK)
  async getAllSubmittedTasks(@Req() req: Request) {
    await this.permissions.requirePermission(
      req.user!.id,
      'submissions.manage',
    );
    const params = this.readSearchParams(req.query);
    const options = pick(req.query, ['page', 'limit', 'sortBy', 'sortOrder']);
    const result = await this.submissions.list(params, options, req.query.kind);
    return {
      message: 'Submissions retrieved successfully',
      meta: result.meta,
      data: result.data,
    };
  }

  @Get('submissions/me')
  @ApiOperation({ summary: 'Get My submissions' })
  @ApiQuery({ name: 'searchTerm', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'sortBy', required: false, type: String })
  @ApiQuery({ name: 'sortOrder', required: false, type: String })
  @ApiQuery({ name: 'kind', required: false, enum: ['task', 'work'] })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['pending', 'approved', 'rejected', 'all'],
  })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('user'))
  @HttpCode(HttpStatus.OK)
  async mySubmissonList(@Req() req: Request) {
    const params = this.readSearchParams(req.query);
    const options = pick(req.query, ['page', 'limit', 'sortBy', 'sortOrder']);
    const result = await this.submissions.mySubmissonList(
      params,
      options,
      req.user!.id,
      req.query.kind,
    );
    return {
      message: 'My submissions retrieved successfully',
      meta: result.meta,
      data: result.data,
    };
  }

  @Get('submissions/:id')
  @ApiOperation({ summary: 'get single submission' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @HttpCode(HttpStatus.OK)
  async getSingleSubmission(@Param('id') id: string, @Req() req: Request) {
    await this.permissions.requirePermission(
      req.user!.id,
      'submissions.manage',
    );
    const result = await this.submissions.getSingleSubmission(id);
    return {
      message: 'Submission retrieved successfully',
      data: result,
    };
  }

  @Patch('submissions/:id/approve')
  @ApiOperation({ summary: 'Approve a submission' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @HttpCode(HttpStatus.OK)
  async approveTask(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto?: ApproveTaskSubmissionDto,
  ) {
    await this.permissions.requirePermission(
      req.user!.id,
      'submissions.manage',
    );
    const result = await this.submissions.approve(
      id,
      req.user!.id,
      dto,
      req.user!.role,
    );
    return { message: 'Submission approved successfully', data: result };
  }

  @Patch('submissions/:id/reject')
  @ApiOperation({ summary: 'Reject a submission' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  @HttpCode(HttpStatus.OK)
  async rejectTask(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto?: RejectTaskSubmissionDto,
  ) {
    await this.permissions.requirePermission(
      req.user!.id,
      'submissions.manage',
    );
    const result = await this.submissions.reject(id, req.user!.id, dto?.note);
    return { message: 'Submission rejected successfully', data: result };
  }

  @Get('rewards/balance')
  @ApiOperation({ summary: 'get Task Reward Balance' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('user'))
  @HttpCode(HttpStatus.OK)
  async getRewardBalance(@Req() req: Request) {
    const result = await this.submissions.taskRewardBalance(req.user!.id);
    return { message: 'Reward balance retrieved successfully', data: result };
  }

  @Delete('submissions/:id')
  @ApiOperation({ summary: 'Delete a pending or rejected submission' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('admin', 'superadmin'))
  async deleteSubmission(@Param('id') id: string, @Req() req: Request) {
    await this.permissions.requirePermission(
      req.user!.id,
      'submissions.manage',
    );
    const result = await this.submissions.deleteSubmission(id);
    return { message: 'Submission deleted successfully', data: result };
  }

  @Patch('submissions/:id/resubmit')
  @ApiOperation({ summary: 'Resubmit a rejected submission' })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('user'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['image'],
      properties: {
        image: { type: 'string', format: 'binary' },
        claimedAmount: { type: 'number', example: 500 },
        note: { type: 'string', example: 'নতুন স্ক্রিনশট দিয়েছি' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('image', fileUpload.uploadConfig))
  async resubmitTask(
    @Param('id') id: string,
    @Req() req: Request,
    @UploadedFile() image: Express.Multer.File,
    @Body() dto?: ResubmitTaskDto,
  ) {
    const result = await this.submissions.resubmit(
      id,
      req.user!.id,
      image,
      dto,
    );
    return { message: 'Task resubmitted successfully', data: result };
  }
}
