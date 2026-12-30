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
import { Product } from '../product/entities/product.entity';
import { effectiveResellCommission } from '../product/product-profit';
import { SettingsService } from '../settings/settings.service';
import { User } from '../user/entities/user.entity';
import { IncomeEntry } from '../wallet/income-entry.entity';
import {
  ApproveResellDto,
  CreateResellDto,
  RejectResellDto,
} from './reselling.dto';
import { RESELL_STATUSES, ResellSubmission } from './reselling.entity';

@Injectable()
export class ResellingService {
  constructor(
    @InjectModel(ResellSubmission.name)
    private readonly submissions: Model<ResellSubmission>,
    @InjectModel(Product.name) private readonly products: Model<Product>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(IncomeEntry.name)
    private readonly incomes: Model<IncomeEntry>,
    @InjectConnection() private readonly connection: Connection,
    private readonly settings: SettingsService,
  ) {}

  private async findProduct(code: string) {
    const trimmed = code.trim();
    const product = await this.products
      .findOne(
        isObjectIdOrHexString(trimmed)
          ? { _id: trimmed }
          : { productCode: trimmed.toUpperCase() },
      )
      .select('name productCode')
      .lean();
    return product;
  }

  async submit(
    userId: string,
    dto: CreateResellDto,
    screenshot?: Express.Multer.File,
  ) {
    if (!screenshot) throw new BadRequestException('Screenshot is required');
    await requirePermanentMember(this.connection, userId);
    const active = await this.users.exists({
      _id: userId,
      role: 'user',
      status: 'active',
    });
    if (!active) throw new ForbiddenException('Active user account required');

    const product = await this.findProduct(dto.productCode);
    const { url } = await fileUpload.uploadToCloudinary(screenshot, 'image');

    return this.submissions.create({
      userId,
      productCode: product?.productCode ?? dto.productCode.trim(),
      productId: product?._id,
      productName: product?.name,
      screenshotUrl: url,
      quantity: dto.quantity ?? 1,
      customerName: dto.customerName?.trim() || undefined,
      customerPhone: dto.customerPhone?.trim() || undefined,
      customerAddress: dto.customerAddress?.trim() || undefined,
      note: dto.note?.trim() || undefined,
    });
  }

  async list(options: IOptions, status: unknown, userId?: string) {
    const statusFilter =
      typeof status === 'string' && status !== 'all' ? status : undefined;
    if (
      statusFilter &&
      !RESELL_STATUSES.includes(
        statusFilter as (typeof RESELL_STATUSES)[number],
      )
    ) {
      throw new BadRequestException('Invalid status');
    }
    const filter = {
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(userId ? { userId: new Types.ObjectId(userId) } : {}),
    };
    const { page, limit, skip } = paginationHelper(options);
    const [rows, total, { resellCommissionRate }] = await Promise.all([
      this.submissions
        .find(filter)
        .populate('userId', 'fullName email phoneNumber')
        .populate(
          'productId',
          'name productCode resellCommission discountPrice orginalPrice +purchasePrice',
        )
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.submissions.countDocuments(filter),
      this.settings.get(),
    ]);
    // Suggested commission per piece: fixed ৳, else settings % of profit.
    const data = rows.map((row) => {
      const product = row.productId as unknown as
        | (Partial<Product> & { _id: Types.ObjectId })
        | null;
      if (!product || !('name' in product)) return row;
      return {
        ...row,
        productId: {
          _id: product._id,
          name: product.name,
          productCode: product.productCode,
          resellCommission: effectiveResellCommission(
            product,
            resellCommissionRate,
          ),
        },
      };
    });
    return { data, meta: { total, page, limit } };
  }

  async approve(id: string, adminId: string, dto: ApproveResellDto) {
    if (!isObjectIdOrHexString(id)) throw new BadRequestException('Invalid ID');
    await this.incomes.init();

    return this.connection.transaction(async (session) => {
      const submission = await this.submissions.findOneAndUpdate(
        { _id: id, status: 'pending' },
        {
          $set: {
            status: 'approved',
            rewardAmount: dto.rewardAmount,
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
            type: 'reselling_income',
            amount: dto.rewardAmount,
            sourceId: submission._id,
            note: `Reselling: ${submission.productName ?? submission.productCode}`,
          },
        ],
        { session },
      );
      return submission;
    });
  }

  async reject(id: string, adminId: string, dto?: RejectResellDto) {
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
