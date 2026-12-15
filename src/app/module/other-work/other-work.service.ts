import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, isObjectIdOrHexString, Model, Types } from 'mongoose';
import { fileUpload } from '../../helpers/fileUploder';
import { requirePermanentMember } from '../../helpers/membership';
import paginationHelper, { IOptions } from '../../helpers/pagenation';
import { User } from '../user/entities/user.entity';
import { IncomeEntry } from '../wallet/income-entry.entity';
import {
  ApproveOtherWorkDto,
  CreateOtherWorkDto,
  RejectOtherWorkDto,
} from './other-work.dto';
import { OTHER_WORK_STATUSES, OtherWorkSubmission } from './other-work.entity';

@Injectable()
export class OtherWorkService {
  constructor(
    @InjectModel(OtherWorkSubmission.name)
    private readonly submissions: Model<OtherWorkSubmission>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(IncomeEntry.name)
    private readonly incomes: Model<IncomeEntry>,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  async submit(
    userId: string,
    dto: CreateOtherWorkDto,
    screenshot?: Express.Multer.File,
  ) {
    if (!screenshot) throw new BadRequestException('Screenshot is required');
    const active = await this.users.exists({
      _id: userId,
      role: 'user',
      status: 'active',
    });
    if (!active) throw new ForbiddenException('Active user account required');
    // Client rule: work is only for members with an active package.
    await requirePermanentMember(this.connection, userId);

    const { url } = await fileUpload.uploadToCloudinary(screenshot, 'image');
    return this.submissions.create({
      userId,
      workName: dto.workName.trim(),
      claimedAmount: dto.claimedAmount,
      screenshotUrl: url,
      note: dto.note?.trim() || undefined,
    });
  }

  async list(options: IOptions, status: unknown, userId?: string) {
    const statusFilter =
      typeof status === 'string' && status !== 'all' ? status : undefined;
    if (
      statusFilter &&
      !OTHER_WORK_STATUSES.includes(
        statusFilter as (typeof OTHER_WORK_STATUSES)[number],
      )
    ) {
      throw new BadRequestException('Invalid status');
    }
    const filter = {
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(userId ? { userId: new Types.ObjectId(userId) } : {}),
    };
    const { page, limit, skip } = paginationHelper(options);
    const [data, total] = await Promise.all([
      this.submissions
        .find(filter)
        .populate('userId', 'fullName email phoneNumber')
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit),
      this.submissions.countDocuments(filter),
    ]);
    return { data, meta: { total, page, limit } };
  }

  /** Approve and add the balance in one step (one transaction). */
  async approve(id: string, adminId: string, dto: ApproveOtherWorkDto) {
    if (!isObjectIdOrHexString(id)) throw new BadRequestException('Invalid ID');
    await this.incomes.init();

    return this.connection.transaction(async (session) => {
      const submission = await this.submissions.findOneAndUpdate(
        { _id: id, status: 'pending' },
        {
          $set: {
            status: 'approved',
            approvedAmount: dto.amount,
            adminNote: dto.adminNote?.trim() || undefined,
            reviewedBy: adminId,
            reviewedAt: new Date(),
          },
        },
        { new: true, session },
      );
      if (!submission) {
        const exists = await this.submissions.exists({ _id: id });
        if (!exists) throw new NotFoundException('Submission not found');
        throw new ConflictException('Submission is not pending');
      }

      await this.incomes.create(
        [
          {
            userId: submission.userId,
            type: 'other_work_income',
            amount: dto.amount,
            sourceId: submission._id,
            note: `Other work: ${submission.workName}`,
          },
        ],
        { session },
      );
      return submission;
    });
  }

  async reject(id: string, adminId: string, dto?: RejectOtherWorkDto) {
    if (!isObjectIdOrHexString(id)) throw new BadRequestException('Invalid ID');
    const submission = await this.submissions.findOneAndUpdate(
      { _id: id, status: 'pending' },
      {
        $set: {
          status: 'rejected',
          adminNote: dto?.adminNote?.trim() || undefined,
          reviewedBy: adminId,
          reviewedAt: new Date(),
        },
      },
      { new: true },
    );
    if (!submission) throw new ConflictException('Submission is not pending');
    return submission;
  }
}
