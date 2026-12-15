import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { User, UserDocument } from '../user/entities/user.entity';
import { Model } from 'mongoose';
import { kindFilter, Task, TaskDocument } from './entities/task.entity';
import { TaskSubmission } from './entities/task-submission.entity';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { fileUpload } from 'src/app/helpers/fileUploder';
import { IFilterParams } from 'src/app/helpers/pick';
import paginationHelper, { IOptions } from 'src/app/helpers/pagenation';
import buildWhereConditions from 'src/app/helpers/buildWhereConditions';

@Injectable()
export class TaskService {
  constructor(
    @InjectModel(User.name) private readonly UserModel: Model<UserDocument>,
    @InjectModel(Task.name) private readonly TaskModule: Model<TaskDocument>,
    @InjectModel(TaskSubmission.name)
    private readonly submissions: Model<TaskSubmission>,
  ) {}

  async createTask(
    adminId: string,
    payload: CreateTaskDto,
    file?: Express.Multer.File,
  ) {
    const admin = await this.UserModel.findById(adminId);
    if (!admin) {
      throw new NotFoundException('admin is not found');
    }

    if (file) {
      const { url } = await fileUpload.uploadToCloudinary(file);
      payload.image = url;
    }
    const isWork = payload.kind === 'work';
    const task = await this.TaskModule.create({
      ...payload,
      kind: isWork ? 'work' : 'task',
      // Permanent work never expires.
      ...(isWork ? { deadlineAt: undefined } : {}),
      createBy: admin.id,
    });

    return task;
  }

  async getAllTask(param: IFilterParams, option: IOptions, kind?: unknown) {
    const { limit, page, skip, sortBy, sortOrder } = paginationHelper(option);

    const whereConditions = buildWhereConditions(
      param,
      ['title', 'description', 'instructions', 'status'],
      { archivedAt: { $exists: false }, ...kindFilter(kind) },
    );

    const result = await this.TaskModule.find(whereConditions)
      .skip(skip)
      .limit(limit)
      .sort({ [sortBy]: sortOrder });

    const total = await this.TaskModule.countDocuments(whereConditions);

    return {
      data: result,
      meta: {
        total,
        page,
        limit,
      },
    };
  }

  async getSingleTask(id: string) {
    const task = await this.TaskModule.findOne({
      _id: id,
      archivedAt: { $exists: false },
    });
    if (!task) throw new NotFoundException('Task not found');

    return task;
  }

  async updateTask(
    id: string,
    payload: UpdateTaskDto,
    file?: Express.Multer.File,
  ) {
    const task = await this.getSingleTask(id);
    const changes = Object.fromEntries(
      Object.entries(payload).filter(([, value]) => value !== undefined),
    );
    task.set(changes);
    if (task.kind === 'work') task.set('deadlineAt', undefined);
    else if (!task.deadlineAt) {
      throw new BadRequestException('A task needs a deadline');
    }

    if (file) {
      const { url } = await fileUpload.uploadToCloudinary(file);
      task.image = url;
    }

    // Re-count taken slots so a limit set later includes old submissions.
    task.usedSlots = await this.submissions.countDocuments({
      taskId: task._id,
      status: { $in: ['pending', 'approved'] },
    });

    return task.save();
  }

  async deleteTask(id: string) {
    const task = await this.TaskModule.findOneAndUpdate(
      { _id: id, archivedAt: { $exists: false } },
      { $set: { archivedAt: new Date() } },
      { new: true },
    );
    if (!task) throw new NotFoundException('Task not found');

    return task;
  }
}
