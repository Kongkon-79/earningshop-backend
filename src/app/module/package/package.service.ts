import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import {
  ClientSession,
  Connection,
  isObjectIdOrHexString,
  Model,
  mongo,
  Types,
} from 'mongoose';
import buildWhereConditions from 'src/app/helpers/buildWhereConditions';
import paginationHelper, { IOptions } from 'src/app/helpers/pagenation';
import { IFilterParams } from 'src/app/helpers/pick';
import { SettingsService } from '../settings/settings.service';
import { User } from '../user/entities/user.entity';
import { IncomeEntry } from '../wallet/income-entry.entity';
import { GenerationCommission } from '../wallet/wallet.entity';
import { CreatePackagePurchaseDto } from './dto/create-package-purchase.dto';
import { CreatePackageDto } from './dto/create-package.dto';
import { UpdatePackageDto } from './dto/update-package.dto';
import { PackagePurchase } from './entities/package-purchase.entity';
import { Package } from './entities/package.entity';

@Injectable()
export class PackageService implements OnModuleInit {
  private readonly logger = new Logger(PackageService.name);

  constructor(
    @InjectModel(Package.name)
    private readonly packageModel: Model<Package>,

    @InjectModel(PackagePurchase.name)
    private readonly purchases: Model<PackagePurchase>,

    @InjectModel(User.name)
    private readonly users: Model<User>,

    @InjectModel(GenerationCommission.name)
    private readonly commissions: Model<GenerationCommission>,

    @InjectModel(IncomeEntry.name)
    private readonly incomes: Model<IncomeEntry>,

    @InjectConnection() private readonly connection: Connection,
    private readonly settings: SettingsService,
  ) {}

  /**
   * Older databases have a non-partial unique index on
   * (paymentMethod, transactionId). It conflicts with the schema's partial
   * index, which made every package purchase fail, and blocks a second COD
   * purchase. syncIndexes drops it and creates the current one.
   */
  async onModuleInit() {
    try {
      await this.purchases.syncIndexes();
    } catch (error) {
      this.logger.error(`Package purchase index sync failed: ${String(error)}`);
    }
  }

  /** Package price must cover referral + generations + sub-admin bonus. */
  private assertDistribution(pkg: {
    price: number;
    generationCount: number;
    perGeneration: number;
    referralBonus?: number;
    subAdminBonus?: number;
  }) {
    const distributed =
      (pkg.referralBonus ?? 30) +
      pkg.generationCount * pkg.perGeneration +
      (pkg.subAdminBonus ?? 7);
    if (Math.round(distributed * 100) > Math.round(pkg.price * 100)) {
      throw new BadRequestException(
        `Distribution (${distributed}) is more than package price (${pkg.price})`,
      );
    }
  }

  async createPackage(userId: string, dto: CreatePackageDto) {
    this.assertDistribution(dto);
    const result = await this.packageModel.create({ ...dto, createBy: userId });
    return result;
  }

  async getAllPackages(params: IFilterParams, options: IOptions) {
    const { limit, page, skip, sortBy, sortOrder } = paginationHelper(options);
    const whereCondition = buildWhereConditions(params, [
      'name',
      'description',
      'status',
    ]);
    const result = await this.packageModel
      .find(whereCondition)
      .skip(skip)
      .limit(limit)
      .sort({ [sortBy]: sortOrder });

    const count = await this.packageModel.countDocuments(whereCondition);
    return { data: result, meta: { limit, page, count } };
  }

  async getAvailablePackages(params: IFilterParams, options: IOptions) {
    const { limit, page, skip, sortBy, sortOrder } = paginationHelper(options);
    const whereCondition = buildWhereConditions(
      params,
      ['name', 'description', 'status'],
      { status: 'active' },
    );
    const result = await this.packageModel
      .find(whereCondition)
      .skip(skip)
      .limit(limit)
      .sort({ [sortBy]: sortOrder });

    const count = await this.packageModel.countDocuments(whereCondition);
    return { data: result, meta: { limit, page, count } };
  }

  async createPurchase(userId: string, dto: CreatePackagePurchaseDto) {
    const user = await this.users.exists({
      _id: userId,
      role: 'user',
      status: 'active',
    });
    if (!user) {
      throw new ForbiddenException('Active user account required');
    }

    const selectedPackage = await this.packageModel.findOne({
      _id: dto.packageId,
      status: 'active',
    });
    if (!selectedPackage) {
      throw new NotFoundException('Active package not found');
    }

    const isCod = dto.paymentMethod === 'cod';
    if (!isCod && (!dto.senderPhone?.trim() || !dto.transactionId?.trim())) {
      throw new BadRequestException(
        'Sender phone and transaction ID are required',
      );
    }
    if (!isCod) {
      const numbers = await this.settings.paymentNumbers();
      if (!numbers.some((item) => item.method === dto.paymentMethod)) {
        throw new BadRequestException('This payment method is not available');
      }
    }

    await this.purchases.init();

    try {
      return await this.purchases.create({
        userId,
        packageId: selectedPackage._id,
        packageName: selectedPackage.name,
        amount: selectedPackage.price,
        generationCount: selectedPackage.generationCount,
        perGeneration: selectedPackage.perGeneration,
        referralBonus: selectedPackage.referralBonus ?? 30,
        subAdminBonus: selectedPackage.subAdminBonus ?? 7,
        paymentMethod: dto.paymentMethod,
        ...(!isCod
          ? {
              senderPhone: dto.senderPhone!.trim(),
              transactionId: dto.transactionId!.trim().toUpperCase(),
            }
          : {}),
        ...(dto.note?.trim() ? { note: dto.note.trim() } : {}),
      });
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw new ConflictException(
          'Transaction ID already used for a package',
        );
      }
      throw error;
    }
  }

  getMyPurchases(userId: string) {
    return this.purchases.find({ userId }).sort({ createdAt: -1 }).exec();
  }

  getAllPurchases(status: unknown) {
    if (
      status !== 'pending' &&
      status !== 'active' &&
      status !== 'rejected' &&
      status !== 'all'
    ) {
      throw new BadRequestException('Invalid package purchase status');
    }

    const filter = status === 'all' ? {} : { status };

    return this.purchases
      .find(filter)
      .populate('userId', 'fullName email')
      .sort({ createdAt: -1 })
      .exec();
  }

  async approvePurchase(id: string, adminId: string) {
    if (!isObjectIdOrHexString(id)) {
      throw new BadRequestException('Invalid package purchase ID');
    }

    await this.commissions.init();
    await this.incomes.init();

    return this.connection.transaction(async (session) => {
      const purchase = await this.purchases.findOneAndUpdate(
        { _id: id, status: 'pending' },
        {
          $set: {
            status: 'active',
            approvedBy: adminId,
            activatedAt: new Date(),
          },
        },
        { new: true, session },
      );

      if (!purchase) {
        const exists = await this.purchases
          .exists({ _id: id })
          .session(session);
        if (!exists) {
          throw new NotFoundException('Package purchase not found');
        }
        throw new ConflictException('Package purchase is not pending');
      }

      const distribution = await this.distributePackageIncome(
        purchase,
        session,
      );
      purchase.distribution = distribution;
      await this.purchases.updateOne(
        { _id: purchase._id },
        {
          $set: {
            distribution,
            referralBonus: purchase.referralBonus,
            subAdminBonus: purchase.subAdminBonus,
          },
        },
        { session },
      );
      return purchase;
    });
  }

  /**
   * Splits an activated package (client spec, 70৳ package):
   *   direct referrer  30৳  -> IncomeEntry referral_income
   *   generation 1..5  4৳ each -> GenerationCommission (level 1 = direct referrer)
   *   nearest sub-admin 7৳ -> IncomeEntry subadmin_income
   *   remainder (13৳)  -> company profit (stored on purchase.distribution)
   * Missing/inactive uplines leave their share with the company.
   */
  private async distributePackageIncome(
    purchase: PackagePurchase & { _id: Types.ObjectId },
    session: ClientSession,
  ) {
    const purchaser = await this.users
      .findById(purchase.userId)
      .select('referredBy')
      .session(session)
      .lean();

    let referralPaid = 0;
    let subAdminPaid = 0;
    const incomeDocs: Array<Partial<IncomeEntry>> = [];

    // Purchases created before these fields existed: use the package values.
    if (purchase.referralBonus == null || purchase.subAdminBonus == null) {
      const pkg = await this.packageModel
        .findById(purchase.packageId)
        .select('referralBonus subAdminBonus')
        .session(session)
        .lean();
      purchase.referralBonus ??= pkg?.referralBonus ?? 30;
      purchase.subAdminBonus ??= pkg?.subAdminBonus ?? 7;
    }

    // 1) Direct referrer bonus
    const referralBonus = purchase.referralBonus ?? 0;
    if (purchaser?.referredBy && referralBonus > 0) {
      const referrer = await this.users
        .findById(purchaser.referredBy)
        .select('status role')
        .session(session)
        .lean();
      if (referrer?.status === 'active' && referrer.role === 'user') {
        incomeDocs.push({
          userId: referrer._id,
          type: 'referral_income',
          amount: referralBonus,
          sourceId: purchase._id,
          note: `Referral bonus: ${purchase.packageName}`,
        });
        referralPaid = referralBonus;
      }
    }

    // 2) Generation commissions
    const generationPaid = await this.distributeGenerationCommissions(
      purchase,
      session,
    );

    // 3) Nearest active sub-admin in the upline
    const subAdminBonus = purchase.subAdminBonus ?? 0;
    if (subAdminBonus > 0) {
      const subAdminId = await this.findUplineSubAdmin(
        purchase.userId,
        session,
      );
      if (subAdminId) {
        incomeDocs.push({
          userId: subAdminId,
          type: 'subadmin_income',
          amount: subAdminBonus,
          sourceId: purchase._id,
          note: `Sub-admin bonus: ${purchase.packageName}`,
        });
        subAdminPaid = subAdminBonus;
      }
    }

    if (incomeDocs.length) {
      await this.incomes.create(incomeDocs, { session, ordered: true });
    }

    const round2 = (n: number) => Math.round(n * 100) / 100;
    return {
      referral: round2(referralPaid),
      generation: round2(generationPaid),
      subAdmin: round2(subAdminPaid),
      company: round2(
        purchase.amount - referralPaid - generationPaid - subAdminPaid,
      ),
    };
  }

  /** Walks up the referral chain and returns the first active sub-admin. */
  private async findUplineSubAdmin(
    userId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<Types.ObjectId | null> {
    const visited = new Set<string>([userId.toString()]);
    let current = await this.users
      .findById(userId)
      .select('referredBy')
      .session(session ?? null)
      .lean();
    for (let hop = 0; hop < 1000 && current?.referredBy; hop++) {
      const id = current.referredBy.toString();
      if (visited.has(id)) break;
      visited.add(id);
      const upline = await this.users
        .findById(current.referredBy)
        .select('referredBy isSubAdmin status role')
        .session(session ?? null)
        .lean();
      if (!upline) break;
      if (
        upline.isSubAdmin &&
        upline.status === 'active' &&
        upline.role === 'user'
      ) {
        return upline._id;
      }
      current = upline;
    }
    return null;
  }

  /** True if `ancestorId` is somewhere above `userId` in the referral chain. */
  private async isInDownline(
    userId: Types.ObjectId,
    ancestorId: string,
  ): Promise<boolean> {
    const visited = new Set<string>([userId.toString()]);
    let current = await this.users.findById(userId).select('referredBy').lean();
    for (let hop = 0; hop < 1000 && current?.referredBy; hop++) {
      const id = current.referredBy.toString();
      if (id === ancestorId) return true;
      if (visited.has(id)) break;
      visited.add(id);
      current = await this.users
        .findById(current.referredBy)
        .select('referredBy')
        .lean();
    }
    return false;
  }

  private async requireSubAdmin(subAdminId: string) {
    const ok = await this.users.exists({
      _id: subAdminId,
      role: 'user',
      status: 'active',
      isSubAdmin: true,
    });
    if (!ok) throw new ForbiddenException('Active sub-admin account required');
  }

  /**
   * Sub-admin earnings: total bonus, how many accounts it came from, and the
   * latest bonuses with the member and package they came from.
   */
  async getSubAdminSummary(subAdminId: string) {
    await this.requireSubAdmin(subAdminId);
    const userId = new Types.ObjectId(subAdminId);
    const [totals] = await this.incomes.aggregate<{
      total: number;
      count: number;
    }>([
      { $match: { userId, type: 'subadmin_income' } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]);
    const recent = await this.incomes
      .find({ userId, type: 'subadmin_income' })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    const purchases = await this.purchases
      .find({ _id: { $in: recent.map((entry) => entry.sourceId) } })
      .select('userId packageName amount')
      .populate('userId', 'fullName')
      .lean();
    const byId = new Map(purchases.map((p) => [p._id.toString(), p]));
    return {
      totalEarned: Math.round((totals?.total ?? 0) * 100) / 100,
      activatedCount: totals?.count ?? 0,
      recent: recent.map((entry) => {
        const purchase = entry.sourceId
          ? byId.get(entry.sourceId.toString())
          : undefined;
        const member = purchase?.userId as unknown as
          | { fullName?: string }
          | undefined;
        return {
          _id: entry._id,
          amount: entry.amount,
          memberName: member?.fullName ?? null,
          packageName: purchase?.packageName ?? null,
          createdAt: (entry as { createdAt?: Date }).createdAt ?? null,
        };
      }),
    };
  }

  /** Pending package purchases of users in the sub-admin's downline. */
  async getSubAdminPendingPurchases(subAdminId: string) {
    await this.requireSubAdmin(subAdminId);
    const pending = await this.purchases
      .find({ status: 'pending' })
      .populate('userId', 'fullName email phoneNumber')
      .sort({ createdAt: -1 })
      .limit(500)
      .exec();
    const result: typeof pending = [];
    for (const purchase of pending) {
      const user = purchase.userId as unknown as { _id: Types.ObjectId };
      if (user?._id && (await this.isInDownline(user._id, subAdminId))) {
        result.push(purchase);
      }
    }
    return result;
  }

  /** A sub-admin can activate a pending package of their own downline. */
  async approvePurchaseBySubAdmin(id: string, subAdminId: string) {
    if (!isObjectIdOrHexString(id)) {
      throw new BadRequestException('Invalid package purchase ID');
    }
    await this.requireSubAdmin(subAdminId);
    const purchase = await this.purchases.findById(id).select('userId status');
    if (!purchase) throw new NotFoundException('Package purchase not found');
    if (!(await this.isInDownline(purchase.userId, subAdminId))) {
      throw new ForbiddenException('This member is not in your downline');
    }
    return this.approvePurchase(id, subAdminId);
  }

  /** Returns the total paid as generation commission. */
  private async distributeGenerationCommissions(
    purchase: PackagePurchase & { _id: Types.ObjectId },
    session: ClientSession,
  ): Promise<number> {
    const maxLevels = Math.min(purchase.generationCount ?? 0, 5);
    const amount = purchase.perGeneration ?? 0;
    if (maxLevels <= 0 || amount <= 0) return 0;

    const visited = new Set<string>([purchase.userId.toString()]);
    let currentUser = await this.users
      .findById(purchase.userId)
      .select('referredBy')
      .session(session)
      .lean();

    const commissionDocs: Array<{
      userId: Types.ObjectId;
      packagePurchaseId: Types.ObjectId;
      level: number;
      amount: number;
    }> = [];

    for (let level = 1; level <= maxLevels; level++) {
      const uplineId = currentUser?.referredBy;
      if (!uplineId || visited.has(uplineId.toString())) break;
      visited.add(uplineId.toString());

      const upline = await this.users
        .findById(uplineId)
        .select('status referredBy')
        .session(session)
        .lean();
      if (!upline) break;

      if (upline.status === 'active') {
        commissionDocs.push({
          userId: upline._id,
          packagePurchaseId: purchase._id,
          level,
          amount,
        });
      }

      currentUser = upline;
    }

    if (commissionDocs.length > 0) {
      await this.commissions.create(commissionDocs, {
        session,
        ordered: true,
      });
    }
    return commissionDocs.reduce((sum, doc) => sum + doc.amount, 0);
  }

  /** Company profit report from activated packages. */
  async getProfitSummary() {
    const [row] = await this.purchases.aggregate<{
      count: number;
      revenue: number;
      referral: number;
      generation: number;
      subAdmin: number;
      company: number;
    }>([
      { $match: { status: 'active' } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          revenue: { $sum: '$amount' },
          referral: { $sum: { $ifNull: ['$distribution.referral', 0] } },
          generation: { $sum: { $ifNull: ['$distribution.generation', 0] } },
          subAdmin: { $sum: { $ifNull: ['$distribution.subAdmin', 0] } },
          company: {
            $sum: { $ifNull: ['$distribution.company', '$amount'] },
          },
        },
      },
    ]);
    return {
      activatedPackages: row?.count ?? 0,
      packageRevenue: row?.revenue ?? 0,
      referralPaid: row?.referral ?? 0,
      generationPaid: row?.generation ?? 0,
      subAdminPaid: row?.subAdmin ?? 0,
      companyProfit: row?.company ?? 0,
    };
  }

  async updatePackage(id: string, dto: UpdatePackageDto) {
    const current = await this.packageModel.findById(id).lean();
    if (!current) throw new NotFoundException('Package not found');
    this.assertDistribution({ ...current, ...dto } as CreatePackageDto);
    const result = await this.packageModel.findByIdAndUpdate(
      id,
      { $set: dto },
      { new: true, runValidators: true },
    );
    if (!result) throw new NotFoundException('Package not found');
    return result;
  }

  async deletePackage(id: string) {
    if (!isObjectIdOrHexString(id)) {
      throw new BadRequestException('Invalid package ID');
    }
    const result = await this.packageModel.findByIdAndDelete(id);
    if (!result) throw new NotFoundException('Package not found');
    return result;
  }

  async rejectPurchase(id: string, adminId: string, note?: string) {
    const result = await this.purchases.findOneAndUpdate(
      { _id: id, status: 'pending' },
      {
        $set: {
          status: 'rejected',
          rejectedBy: adminId,
          rejectionNote: note?.trim() || undefined,
        },
      },
      { new: true },
    );
    if (!result) throw new ConflictException('Package purchase is not pending');
    return result;
  }
}
