import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { fileUpload } from '../../helpers/fileUploder';
import buildWhereConditions from '../../helpers/buildWhereConditions';
import paginationHelper, { IOptions } from '../../helpers/pagenation';
import { User } from '../user/entities/user.entity';
import {
  kindFilter,
  openNowFilter,
  slotsOpenFilter,
  Task,
} from './entities/task.entity';
import { TaskSubmission } from './entities/task-submission.entity';
import { WalletTransaction } from './entities/wallet-transaction.entity';
import { IncomeEntry } from '../wallet/income-entry.entity';
import { Withdrawal } from '../wallet/wallet.entity';
import { IFilterParams } from 'src/app/helpers/pick';
import { requirePermanentMember } from '../../helpers/membership';
import {
  ClientSession,
  Connection,
  HydratedDocument,
  Model,
  Types,
} from 'mongoose';
import {
  ApproveTaskSubmissionDto,
  ResubmitTaskDto,
  SubmitTaskDto,
} from './dto/submit-task.dto';

const submissionFields =
  'taskId userId taskTitle kind reward claimedAmount approvedAmount imageUrl walletAddress paymentMethod phoneNumber status note reviewedBy reviewedAt createdAt updatedAt __v';

const round2 = (value: number) => Math.round(value * 100) / 100;

@Injectable()
export class TaskSubmissionService implements OnModuleInit {
  private indexesSynced = false;

  constructor(
    @InjectModel(Task.name) private readonly tasks: Model<Task>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(TaskSubmission.name)
    private readonly submissions: Model<TaskSubmission>,
    @InjectModel(WalletTransaction.name)
    private readonly walletTransactions: Model<WalletTransaction>,
    @InjectModel(IncomeEntry.name)
    private readonly incomes: Model<IncomeEntry>,
    @InjectModel(Withdrawal.name)
    private readonly withdrawals: Model<Withdrawal>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  async onModuleInit() {
    await this.ensureIndexes();
  }

  private async ensureIndexes() {
    if (this.indexesSynced) return;
    try {
      const indexes = await this.submissions.collection.indexes();
      const legacy = indexes.find(
        (idx) =>
          idx.name === 'taskId_1_userId_1' && !idx.partialFilterExpression,
      );
      if (legacy) {
        await this.submissions.collection.dropIndex('taskId_1_userId_1');
      }
      await this.submissions.syncIndexes();
      this.indexesSynced = true;
    } catch {
      // Collection may not exist yet; init() will create indexes when first written.
    }
  }

  async availableTasks(
    params: IFilterParams,
    options: IOptions,
    userId: string,
    kind?: unknown,
  ) {
    // Client: only members with an active package get tasks.
    await requirePermanentMember(this.connection, userId);
    const { page, skip, limit, sortBy, sortOrder } = paginationHelper(options);
    const isPermanentWork = kind === 'work';
    // Permanent work stays available so members can submit withdraw screenshots multiple times.
    const submittedTaskIds = isPermanentWork
      ? []
      : await this.submissions.distinct('taskId', {
          userId,
          ...kindFilter('task'),
        });
    const whereConditions = buildWhereConditions(params, ['title', 'status'], {
      ...(submittedTaskIds.length ? { _id: { $nin: submittedTaskIds } } : {}),
      status: 'active',
      archivedAt: { $exists: false },
      ...kindFilter(kind),
      $and: [openNowFilter(), slotsOpenFilter()],
    });

    const result = await this.tasks
      .find(whereConditions)
      .sort({ [sortBy]: sortOrder })
      .skip(skip)
      .limit(limit);

    const total = await this.tasks.countDocuments(whereConditions);

    return { data: result, meta: { total, page, limit } };
  }

  async submit(
    taskId: string,
    userId: string,
    proof: Express.Multer.File,
    dto?: SubmitTaskDto,
  ) {
    const user = await this.users.exists({
      _id: userId,
      role: 'user',
      status: 'active',
    });
    if (!user) {
      throw new ForbiddenException('Active user account required');
    }
    await requirePermanentMember(this.connection, userId);
    await this.ensureIndexes();

    const task = await this.tasks.findById(taskId);
    if (!task) throw new NotFoundException('Available task not found');
    const taskKind = task.kind === 'work' ? 'work' : 'task';
    const isPermanentWork = taskKind === 'work';

    // Fail early, before uploading the proof; reserveSlot re-checks atomically.
    if (task.quantity && (task.usedSlots ?? 0) >= task.quantity) {
      throw new ConflictException('This task is full');
    }

    await this.submissions.init();
    if (
      !isPermanentWork &&
      (await this.submissions.exists({
        taskId: task._id,
        userId,
        ...kindFilter('task'),
      }))
    ) {
      throw new ConflictException('Task already submitted');
    }

    // Permanent কাজ is paid straight to the member: ask how and where.
    const payout = isPermanentWork ? this.workPayout(dto) : undefined;

    let reward = task.reward;
    let claimedAmount: number | undefined;
    if (isPermanentWork) {
      const requested = dto?.claimedAmount;
      if (requested !== undefined) {
        if (!Number.isFinite(requested) || requested <= 0) {
          throw new BadRequestException('Invalid withdraw amount');
        }
        claimedAmount = round2(requested);
        reward = claimedAmount;
      } else {
        // Customer may submit only the screenshot; superadmin sets exact amount on approval.
        reward =
          Number.isFinite(task.reward) && task.reward > 0
            ? round2(task.reward)
            : 0;
      }
    } else if (!Number.isFinite(reward) || reward < 0) {
      throw new BadRequestException('Invalid task reward');
    }

    const image = await fileUpload.uploadToCloudinary(proof, 'image');

    // Take a slot atomically so the limit is never passed.
    await this.reserveSlot(task._id);
    let submission: HydratedDocument<TaskSubmission>;
    try {
      submission = await this.submissions.create({
        taskId: task._id,
        taskTitle: task.title,
        kind: taskKind,
        userId,
        reward,
        ...(claimedAmount !== undefined ? { claimedAmount } : {}),
        ...(payout ?? {}),
        imageUrl: image.url,
        ...(dto?.walletAddress?.trim()
          ? { walletAddress: dto.walletAddress.trim().slice(0, 200) }
          : {}),
        ...(dto?.note?.trim() ? { note: dto.note.trim().slice(0, 500) } : {}),
      });
    } catch (error) {
      await this.releaseSlot(task._id);
      throw error;
    }

    return {
      id: submission.id,
      taskId: submission.taskId,
      kind: submission.kind,
      status: submission.status,
      reward,
      claimedAmount: submission.claimedAmount,
      imageUrl: submission.imageUrl,
    };
  }

  async list(params: IFilterParams, options: IOptions, kind?: unknown) {
    const { page, skip, limit, sortBy, sortOrder } = paginationHelper(options);

    const whereConditions = buildWhereConditions(
      params,
      ['taskTitle', 'status'],
      {
        ...kindFilter(kind),
      },
    );
    const [data, total] = await Promise.all([
      this.submissions
        .find(whereConditions)
        .select(submissionFields)
        .populate('userId', 'fullName email phoneNumber')
        .populate('taskId', 'title reward kind walletNumber')
        .sort({ [sortBy]: sortOrder })
        .skip(skip)
        .limit(limit),
      this.submissions.countDocuments(whereConditions),
    ]);
    return {
      data,
      meta: { total, page, limit },
    };
  }

  async mySubmissonList(
    params: IFilterParams,
    options: IOptions,
    userId: string,
    kind?: unknown,
  ) {
    const { page, skip, limit, sortBy, sortOrder } = paginationHelper(options);

    const whereConditions = buildWhereConditions(
      params,
      ['taskTitle', 'status'],
      {
        userId,
        ...kindFilter(kind),
      },
    );
    const [data, total] = await Promise.all([
      this.submissions
        .find(whereConditions)
        .select(submissionFields)
        .populate('userId', 'fullName email phoneNumber')
        .populate('taskId', 'title reward kind walletNumber')
        .sort({ [sortBy]: sortOrder })
        .skip(skip)
        .limit(limit),
      this.submissions.countDocuments(whereConditions),
    ]);

    return {
      data,
      meta: { total, page, limit },
    };
  }

  async getSingleSubmission(id: string) {
    const submission = await this.submissions
      .findById(id)
      .select(submissionFields)
      .populate('userId', 'fullName email phoneNumber')
      .populate('taskId', 'title reward kind walletNumber');

    if (!submission) throw new NotFoundException('Submission not found');

    return submission;
  }

  async approve(
    id: string,
    adminId: string,
    dto?: ApproveTaskSubmissionDto,
    approverRole?: string,
  ) {
    await this.walletTransactions.init();
    await this.incomes.init();

    return this.connection.transaction(async (session) => {
      const pending = await this.submissions
        .findOne({ _id: id, status: 'pending' })
        .select(submissionFields)
        .session(session);
      if (!pending) throw new ConflictException('Submission is not pending');

      if (
        pending.kind === 'work' &&
        approverRole &&
        approverRole !== 'superadmin'
      ) {
        throw new ForbiddenException(
          'Only the super admin can add permanent work withdraw balance',
        );
      }

      const requested = dto?.amount;
      let finalReward: number | undefined;
      if (requested !== undefined) {
        if (!Number.isFinite(requested) || requested <= 0) {
          throw new BadRequestException(
            'Approved amount must be greater than 0',
          );
        }
        finalReward = round2(requested);
      } else {
        finalReward =
          pending.kind === 'work'
            ? (pending.claimedAmount ?? pending.reward)
            : pending.reward;
      }

      if (
        finalReward === undefined ||
        !Number.isFinite(finalReward) ||
        (pending.kind === 'work' ? finalReward <= 0 : finalReward < 0)
      ) {
        throw new BadRequestException('Submission reward is missing');
      }

      const submission = await this.submissions
        .findOneAndUpdate(
          { _id: id, status: 'pending' },
          {
            $set: {
              status: 'approved',
              reward: finalReward,
              approvedAmount: finalReward,
              ...(dto?.note?.trim() ? { note: dto.note.trim() } : {}),
              reviewedBy: adminId,
              reviewedAt: new Date(),
            },
          },
          { new: true, session },
        )
        .select(submissionFields);
      if (!submission) throw new ConflictException('Submission is not pending');

      // Permanent work withdraw credits user's "other balance" (other_work_income);
      // regular tasks credit task_reward.
      if (pending.kind === 'work') {
        // The super admin pays it straight to the member's number when
        // approving, so it is recorded as an already-paid withdrawal (no
        // service charge) for both histories. Old submissions without a
        // number are paid by hand.
        if (submission.paymentMethod && submission.phoneNumber) {
          await this.withdrawals.create(
            [
              {
                userId: submission.userId,
                amount: finalReward,
                source: 'work',
                serviceChargeRate: 0,
                serviceCharge: 0,
                netAmount: finalReward,
                paymentMethod: submission.paymentMethod,
                phoneNumber: submission.phoneNumber,
                status: 'paid',
                reviewedBy: adminId,
                reviewedAt: new Date(),
                note: `কাজ: ${submission.taskTitle}`,
              },
            ],
            { session },
          );
        }
        await this.incomes.create(
          [
            {
              userId: submission.userId,
              type: 'other_work_income',
              amount: finalReward,
              sourceId: submission._id,
              note: `Permanent work withdraw: ${submission.taskTitle}`,
            },
          ],
          { session },
        );
      } else {
        await this.walletTransactions.create(
          [
            {
              userId: submission.userId,
              submissionId: submission._id,
              amount: finalReward,
            },
          ],
          { session },
        );
      }
      return submission;
    });
  }

  async reject(id: string, adminId: string, note?: string) {
    const submission = await this.reviewPending(
      id,
      adminId,
      'rejected',
      undefined,
      note,
    );
    // A rejected submission frees its slot for someone else.
    await this.releaseSlot(submission.taskId);
    return submission;
  }

  async deleteSubmission(id: string) {
    const submission = await this.submissions
      .findOneAndDelete({ _id: id, status: { $in: ['pending', 'rejected'] } })
      .select(submissionFields);
    if (!submission) {
      throw new NotFoundException('Pending or rejected submission not found');
    }
    if (submission.status === 'pending') {
      await this.releaseSlot(submission.taskId);
    }

    return submission;
  }

  /** bKash/Nagad/Rocket + number a permanent কাজ withdraw is paid to. */
  private workPayout(dto?: { paymentMethod?: string; phoneNumber?: string }) {
    const paymentMethod = dto?.paymentMethod?.trim();
    const phoneNumber = dto?.phoneNumber?.trim();
    if (!paymentMethod || !phoneNumber) {
      throw new BadRequestException(
        'Choose bKash, Nagad or Rocket and give your account number',
      );
    }
    return { paymentMethod, phoneNumber };
  }

  /** Takes one slot, or fails when the task is closed or full. */
  private async reserveSlot(taskId: Types.ObjectId) {
    const reserved = await this.tasks.findOneAndUpdate(
      {
        _id: taskId,
        status: 'active',
        archivedAt: { $exists: false },
        $and: [openNowFilter(), slotsOpenFilter()],
      },
      { $inc: { usedSlots: 1 } },
      { new: true },
    );
    if (!reserved) {
      throw new ConflictException('This task is full or no longer open');
    }
  }

  private async releaseSlot(taskId: Types.ObjectId) {
    await this.tasks.updateOne(
      { _id: taskId, usedSlots: { $gt: 0 } },
      { $inc: { usedSlots: -1 } },
    );
  }

  async resubmit(
    id: string,
    userId: string,
    image: Express.Multer.File,
    dto?: ResubmitTaskDto,
  ) {
    const user = await this.users.exists({
      _id: userId,
      role: 'user',
      status: 'active',
    });
    if (!user) throw new ForbiddenException('Active user account required');
    await requirePermanentMember(this.connection, userId);

    const filter = { _id: id, userId, status: 'rejected' };
    const submission = await this.submissions
      .findOne(filter)
      .select('taskId kind reward claimedAmount');
    if (!submission)
      throw new NotFoundException('Rejected submission not found');

    const task = await this.tasks
      .findOne({
        _id: submission.taskId,
        status: 'active',
        archivedAt: { $exists: false },
        ...openNowFilter(),
      })
      .select('reward kind');
    if (!task) throw new NotFoundException('Available task not found');

    const isPermanentWork = submission.kind === 'work' || task.kind === 'work';
    let reward = submission.reward ?? task.reward;
    let claimedAmount = submission.claimedAmount;
    if (isPermanentWork && dto?.claimedAmount !== undefined) {
      if (!Number.isFinite(dto.claimedAmount) || dto.claimedAmount <= 0) {
        throw new BadRequestException('Invalid withdraw amount');
      }
      claimedAmount = round2(dto.claimedAmount);
      reward = claimedAmount;
    }
    if (
      !Number.isFinite(reward) ||
      (isPermanentWork ? reward <= 0 : reward < 0)
    ) {
      throw new BadRequestException('Invalid task reward');
    }

    const { url } = await fileUpload.uploadToCloudinary(image, 'image');
    // Resubmitting takes a slot again (the rejection freed it).
    await this.reserveSlot(submission.taskId);
    const result = await this.submissions
      .findOneAndUpdate(
        filter,
        {
          $set: {
            status: 'pending',
            imageUrl: url,
            reward,
            // A corrected payout number can come with the new screenshot.
            ...(isPermanentWork && dto?.paymentMethod && dto?.phoneNumber
              ? this.workPayout(dto)
              : {}),
            ...(claimedAmount !== undefined ? { claimedAmount } : {}),
            ...(dto?.note?.trim()
              ? { note: dto.note.trim().slice(0, 500) }
              : {}),
          },
          $unset: {
            ...(dto?.note?.trim() ? {} : { note: '' }),
            approvedAmount: '',
            reviewedBy: '',
            reviewedAt: '',
          },
        },
        { new: true },
      )
      .select(submissionFields);
    if (!result) {
      await this.releaseSlot(submission.taskId);
      throw new ConflictException('Submission is no longer rejected');
    }

    return result;
  }

  private async reviewPending(
    id: string,
    adminId: string,
    status: 'approved' | 'rejected',
    session?: ClientSession,
    note?: string,
  ) {
    const submission = await this.submissions
      .findOneAndUpdate(
        { _id: id, status: 'pending' },
        {
          $set: {
            status,
            note: note?.trim() || undefined,
            reviewedBy: adminId,
            reviewedAt: new Date(),
          },
        },
        { new: true, session },
      )
      .select(submissionFields);
    if (!submission) throw new ConflictException('Submission is not pending');
    return submission;
  }

  async taskRewardBalance(userId: string) {
    const [balance] = await this.walletTransactions.aggregate<{
      total: number;
    }>([
      { $match: { userId: new Types.ObjectId(userId), type: 'task_reward' } },
      {
        $group: {
          _id: null,
          total: {
            $sum: { $ifNull: ['$amount', { $divide: ['$amountMinor', 100] }] },
          },
        },
      },
    ]);
    return { balance: balance?.total ?? 0, currency: 'BDT' };
  }
}
