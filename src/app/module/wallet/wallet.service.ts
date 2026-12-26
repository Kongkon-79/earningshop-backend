import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import {
  ClientSession,
  Connection,
  isObjectIdOrHexString,
  Model,
  mongo,
  PipelineStage,
  Types,
} from 'mongoose';
import paginationHelper, { IOptions } from '../../helpers/pagenation';
import { WalletTransaction } from '../task/entities/wallet-transaction.entity';
import { User } from '../user/entities/user.entity';
import { SettingsService } from '../settings/settings.service';
import { IncomeEntry, INCOME_TYPES } from './income-entry.entity';
import { AdjustWalletDto, CreateWithdrawalDto } from './wallet.dto';
import {
  GenerationCommission,
  WalletAdjustment,
  Withdrawal,
} from './wallet.entity';

const taskAmount = { $ifNull: ['$amount', { $divide: ['$amountMinor', 100] }] };
const toMinor = (amount: string | object) => ({
  $round: [{ $multiply: [amount, 100] }, 0],
});

const TRANSACTION_TYPES = [
  'all',
  'task_reward',
  'generation_commission',
  'withdrawal',
  'adjustment',
  ...INCOME_TYPES,
] as const;

/** Income types that count as "earned" (for totals and the leaderboard). */
const EARNING_INCOME_TYPES = [
  'referral_income',
  'subadmin_income',
  'reselling_income',
  'other_work_income',
  'purchase_reward',
] as const;

export const round2 = (value: number) => Math.round(value * 100) / 100;

@Injectable()
export class WalletService {
  constructor(
    @InjectModel(WalletTransaction.name)
    private readonly tasks: Model<WalletTransaction>,
    @InjectModel(GenerationCommission.name)
    private readonly commissions: Model<GenerationCommission>,
    @InjectModel(Withdrawal.name)
    private readonly withdrawals: Model<Withdrawal>,
    @InjectModel(WalletAdjustment.name)
    private readonly adjustments: Model<WalletAdjustment>,
    @InjectModel(IncomeEntry.name)
    private readonly incomes: Model<IncomeEntry>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectConnection() private readonly connection: Connection,
    private readonly settings: SettingsService,
  ) {}

  async getBalance(userId?: string, session?: ClientSession) {
    const filter = userId ? { userId: new Types.ObjectId(userId) } : {};
    const taskQuery = this.tasks.aggregate<{ total: number }>([
      { $match: { ...filter, type: 'task_reward' } },
      { $group: { _id: null, total: { $sum: toMinor(taskAmount) } } },
    ]);
    const commissionQuery = this.commissions.aggregate<{
      _id: number | null;
      total: number;
    }>([
      { $match: filter },
      { $group: { _id: '$level', total: { $sum: toMinor('$amount') } } },
    ]);
    const withdrawalQuery = this.withdrawals.aggregate<{
      _id: string;
      total: number;
      token: number;
    }>([
      {
        $match: {
          ...filter,
          status: { $in: ['pending', 'paid'] },
          // কাজ payouts are paid from the work income itself, not the wallet.
          source: { $ne: 'work' },
        },
      },
      {
        $group: {
          _id: '$status',
          total: { $sum: toMinor('$amount') },
          token: {
            $sum: {
              $cond: [
                { $eq: [{ $ifNull: ['$source', 'main'] }, 'token'] },
                toMinor('$amount'),
                0,
              ],
            },
          },
        },
      },
    ]);
    const adjustmentQuery = this.adjustments.aggregate<{
      _id: string;
      total: number;
    }>([
      { $match: filter },
      { $group: { _id: '$type', total: { $sum: toMinor('$amount') } } },
    ]);

    const incomeQuery = this.incomes.aggregate<{
      _id: string;
      total: number;
    }>([
      { $match: filter },
      { $group: { _id: '$type', total: { $sum: toMinor('$amount') } } },
    ]);
    const withdrawalChargeQuery = this.withdrawals.aggregate<{
      total: number;
    }>([
      { $match: { ...filter, status: 'paid' } },
      { $group: { _id: null, total: { $sum: toMinor('$serviceCharge') } } },
    ]);

    if (session) {
      taskQuery.session(session);
      commissionQuery.session(session);
      withdrawalQuery.session(session);
      adjustmentQuery.session(session);
      incomeQuery.session(session);
      withdrawalChargeQuery.session(session);
    }

    const [task] = await taskQuery;
    const commissionRows = await commissionQuery;
    const withdrawalTotals = await withdrawalQuery;
    const adjustmentTotals = await adjustmentQuery;
    const incomeRows = await incomeQuery;
    const [withdrawalCharges] = await withdrawalChargeQuery;
    const income = (type: string) =>
      incomeRows.find((row) => row._id === type)?.total ?? 0;

    const taskTotal = task?.total ?? 0;
    const commissionTotal = commissionRows.reduce(
      (sum, row) => sum + row.total,
      0,
    );
    const referralIncome = income('referral_income');
    const subAdminIncome = income('subadmin_income');
    const resellingIncome = income('reselling_income');
    const otherWorkIncome = income('other_work_income');
    const purchaseReward = income('purchase_reward');
    const orderPayments = income('order_payment');
    const orderRefunds = income('order_refund');
    const pending =
      withdrawalTotals.find((row) => row._id === 'pending')?.total ?? 0;
    const paid = withdrawalTotals.find((row) => row._id === 'paid')?.total ?? 0;
    const tokenWithdrawn = withdrawalTotals.reduce(
      (sum, row) => sum + (row.token ?? 0),
      0,
    );
    const adjustmentCredit =
      adjustmentTotals.find((row) => row._id === 'credit')?.total ?? 0;
    const adjustmentDebit =
      adjustmentTotals.find((row) => row._id === 'debit')?.total ?? 0;

    const totalIncome =
      taskTotal +
      commissionTotal +
      referralIncome +
      subAdminIncome +
      resellingIncome +
      otherWorkIncome +
      purchaseReward +
      adjustmentCredit;

    // Client: permanent-work (other work) income only adds to the income
    // boxes and total; the super admin pays it out directly with no service
    // charge, so it is never withdrawable from the wallet.
    const balanceMinor =
      totalIncome -
      otherWorkIncome +
      orderRefunds -
      orderPayments -
      adjustmentDebit -
      pending -
      paid;
    // Token pocket: 2% purchase rewards, used in orders or withdrawn.
    const tokenMinor =
      purchaseReward + orderRefunds - orderPayments - tokenWithdrawn;

    return {
      balance: balanceMinor / 100,
      tokenBalance: tokenMinor / 100,
      mainBalance: (balanceMinor - tokenMinor) / 100,
      // ---- client's 5 income boxes + total ----
      totalIncome: totalIncome / 100,
      referralIncome: referralIncome / 100,
      generationIncome: commissionTotal / 100,
      resellingIncome: resellingIncome / 100,
      purchaseReward: purchaseReward / 100,
      workIncome: taskTotal / 100,
      otherIncome: (subAdminIncome + otherWorkIncome + adjustmentCredit) / 100,
      otherWorkIncome: otherWorkIncome / 100,
      subAdminIncome: subAdminIncome / 100,
      orderWalletUsed: (orderPayments - orderRefunds) / 100,
      withdrawalServiceCharges: (withdrawalCharges?.total ?? 0) / 100,
      // ---- legacy keys (kept for existing UI) ----
      taskRewards: taskTotal / 100,
      generationCommission: commissionTotal / 100,
      referralBonus: referralIncome / 100,
      adjustmentCredits: adjustmentCredit / 100,
      adjustmentDebits: adjustmentDebit / 100,
      pendingWithdrawals: pending / 100,
      paidWithdrawals: paid / 100,
      currency: 'BDT',
    };
  }

  getTransactions(userId: string, options: IOptions) {
    const filter = { userId: new Types.ObjectId(userId) };
    const { skip, limit } = this.getPagination(options);
    return this.tasks.aggregate([
      ...this.buildTransactionPipeline(filter),
      { $sort: { createdAt: -1, _id: -1 } },
      { $skip: skip },
      { $limit: limit },
    ]);
  }

  async getAllTransactions(
    filters: { userId?: unknown; type?: unknown },
    options: IOptions,
  ) {
    const { skip, limit, page } = this.getPagination(options);
    const type = typeof filters.type === 'string' ? filters.type : 'all';
    if (
      !TRANSACTION_TYPES.includes(type as (typeof TRANSACTION_TYPES)[number])
    ) {
      throw new BadRequestException('Invalid transaction type');
    }

    const match: Record<string, unknown> = {};
    if (filters.userId !== undefined && filters.userId !== '') {
      if (
        typeof filters.userId !== 'string' ||
        !isObjectIdOrHexString(filters.userId)
      ) {
        throw new BadRequestException('Invalid user ID');
      }
      match.userId = new Types.ObjectId(filters.userId);
    }

    const pipeline: PipelineStage[] = [
      ...this.buildTransactionPipeline(match),
      ...(type === 'all' ? [] : [{ $match: { type } }]),
      { $sort: { createdAt: -1, _id: -1 } },
      {
        $facet: {
          data: [
            { $skip: skip },
            { $limit: limit },
            {
              $lookup: {
                from: this.users.collection.name,
                localField: 'userId',
                foreignField: '_id',
                pipeline: [{ $project: { fullName: 1, email: 1 } }],
                as: 'user',
              },
            },
            {
              $unwind: {
                path: '$user',
                preserveNullAndEmptyArrays: true,
              },
            },
          ],
          meta: [{ $count: 'total' }],
        },
      },
    ];

    const [result] = await this.tasks.aggregate<{
      data: unknown[];
      meta: Array<{ total: number }>;
    }>(pipeline);

    const total = result?.meta[0]?.total ?? 0;
    return {
      data: result?.data ?? [],
      meta: { total, page, limit },
    };
  }

  private buildTransactionPipeline(
    match: Record<string, unknown>,
  ): PipelineStage[] {
    return [
      { $match: { ...match, type: 'task_reward' } },
      { $project: { userId: 1, type: 1, createdAt: 1, amount: taskAmount } },
      {
        $unionWith: {
          coll: this.commissions.collection.name,
          pipeline: [
            { $match: match },
            {
              $project: {
                userId: 1,
                type: { $literal: 'generation_commission' },
                level: 1,
                createdAt: 1,
                amount: 1,
              },
            },
          ],
        },
      },
      {
        $unionWith: {
          coll: this.withdrawals.collection.name,
          pipeline: [
            { $match: match },
            {
              $project: {
                userId: 1,
                type: { $literal: 'withdrawal' },
                source: { $ifNull: ['$source', 'main'] },
                createdAt: 1,
                amount: 1,
                serviceCharge: 1,
                netAmount: 1,
                status: 1,
              },
            },
          ],
        },
      },
      {
        $unionWith: {
          coll: this.adjustments.collection.name,
          pipeline: [
            { $match: match },
            {
              $project: {
                userId: 1,
                type: { $literal: 'adjustment' },
                adjustmentType: '$type',
                note: 1,
                createdAt: 1,
                amount: 1,
              },
            },
          ],
        },
      },
      {
        $unionWith: {
          coll: this.incomes.collection.name,
          pipeline: [
            { $match: match },
            {
              $project: {
                userId: 1,
                type: 1,
                note: 1,
                serviceCharge: 1,
                createdAt: 1,
                amount: 1,
              },
            },
          ],
        },
      },
    ];
  }

  /** Public leaderboard: top earners (all income types). */
  async getTopEarners(limitInput: unknown, periodInput: unknown) {
    const limit = Math.min(Math.max(Number(limitInput) || 10, 1), 50);
    const period = periodInput === 'month' ? 'month' : 'all';
    const since =
      period === 'month'
        ? new Date(new Date().getFullYear(), new Date().getMonth(), 1)
        : undefined;
    const dateMatch = since ? { createdAt: { $gte: since } } : {};

    const rows = await this.tasks.aggregate<{
      _id: Types.ObjectId;
      total: number;
      workIncome: number;
      resellingIncome: number;
      fullName: string;
      profilePicture?: string;
    }>([
      { $match: { type: 'task_reward', ...dateMatch } },
      {
        $project: {
          userId: 1,
          amount: taskAmount,
          kind: { $literal: 'work' },
        },
      },
      {
        $unionWith: {
          coll: this.commissions.collection.name,
          pipeline: [
            { $match: dateMatch },
            {
              $project: {
                userId: 1,
                amount: 1,
                kind: { $literal: 'generation' },
              },
            },
          ],
        },
      },
      {
        $unionWith: {
          coll: this.incomes.collection.name,
          pipeline: [
            {
              $match: {
                ...dateMatch,
                type: { $in: [...EARNING_INCOME_TYPES] },
              },
            },
            { $project: { userId: 1, amount: 1, kind: '$type' } },
          ],
        },
      },
      {
        $group: {
          _id: '$userId',
          total: { $sum: toMinor('$amount') },
          workIncome: {
            $sum: {
              $cond: [
                { $in: ['$kind', ['work', 'other_work_income']] },
                toMinor('$amount'),
                0,
              ],
            },
          },
          resellingIncome: {
            $sum: {
              $cond: [
                { $eq: ['$kind', 'reselling_income'] },
                toMinor('$amount'),
                0,
              ],
            },
          },
        },
      },
      { $match: { total: { $gt: 0 } } },
      { $sort: { total: -1, _id: 1 } },
      { $limit: limit * 2 },
      {
        $lookup: {
          from: this.users.collection.name,
          localField: '_id',
          foreignField: '_id',
          pipeline: [
            { $match: { role: 'user', status: 'active' } },
            { $project: { fullName: 1, profilePicture: 1 } },
          ],
          as: 'user',
        },
      },
      { $unwind: '$user' },
      { $limit: limit },
      {
        $project: {
          total: 1,
          workIncome: 1,
          resellingIncome: 1,
          fullName: '$user.fullName',
          profilePicture: '$user.profilePicture',
        },
      },
    ]);

    return {
      period,
      data: rows.map((row, index) => ({
        rank: index + 1,
        userId: row._id,
        fullName: row.fullName,
        profilePicture: row.profilePicture ?? null,
        totalIncome: row.total / 100,
        workIncome: row.workIncome / 100,
        resellingIncome: row.resellingIncome / 100,
      })),
    };
  }

  async getUserBalance(userId: string) {
    if (!isObjectIdOrHexString(userId)) {
      throw new BadRequestException('Invalid user ID');
    }
    const exists = await this.users.exists({ _id: userId });
    if (!exists) {
      throw new NotFoundException('User not found');
    }
    return this.getBalance(userId);
  }

  async adjustUserWallet(
    userId: string,
    adminId: string,
    dto: AdjustWalletDto,
  ) {
    if (!isObjectIdOrHexString(userId)) {
      throw new BadRequestException('Invalid user ID');
    }

    return this.connection.transaction(async (session) => {
      const user = await this.users.findOneAndUpdate(
        { _id: userId, role: 'user' },
        { $inc: { walletRevision: 1 } },
        { session, timestamps: false, new: true },
      );
      if (!user) {
        throw new NotFoundException('User not found');
      }

      if (dto.type === 'debit') {
        const currentWallet = await this.getBalance(userId, session);
        if (currentWallet.balance < dto.amount) {
          throw new ConflictException('Insufficient wallet balance');
        }
      }

      const [adjustment] = await this.adjustments.create(
        [
          {
            userId,
            adminId,
            type: dto.type,
            amount: dto.amount,
            note: dto.note?.trim() || undefined,
          },
        ],
        { session },
      );

      const wallet = await this.getBalance(userId, session);
      return { adjustment, wallet };
    });
  }

  async requestWithdrawal(userId: string, dto: CreateWithdrawalDto) {
    return this.connection.transaction(async (session) => {
      // Serialize withdrawal requests for the same user.
      const user = await this.users.updateOne(
        { _id: userId, role: 'user', status: 'active' },
        { $inc: { walletRevision: 1 } },
        { session, timestamps: false },
      );
      if (!user.matchedCount)
        throw new ForbiddenException('Active user account required');

      const settings = await this.settings.get(session);
      const source = dto.source ?? 'main';
      // Token balance has its own minimum (default ৳50), set by admin.
      const minimum =
        source === 'token'
          ? settings.tokenMinWithdrawal
          : settings.minWithdrawal;
      if (dto.amount < minimum) {
        throw new BadRequestException(
          source === 'token'
            ? `Minimum token withdrawal is ${minimum} BDT`
            : `Minimum withdrawal is ${minimum} BDT`,
        );
      }

      const wallet = await this.getBalance(userId, session);
      const available =
        source === 'token' ? wallet.tokenBalance : wallet.mainBalance;
      if (available < dto.amount)
        throw new ConflictException(
          source === 'token'
            ? 'Insufficient token balance'
            : 'Insufficient wallet balance',
        );

      // Token withdrawals use the super-admin "token withdraw %";
      // income withdrawals use the normal service charge.
      const serviceChargeRate =
        source === 'token'
          ? settings.tokenWithdrawChargeRate
          : settings.serviceChargeRate;
      const serviceCharge = round2((dto.amount * serviceChargeRate) / 100);
      const netAmount = round2(dto.amount - serviceCharge);

      const [request] = await this.withdrawals.create(
        [
          {
            ...dto,
            source,
            userId,
            serviceChargeRate,
            serviceCharge,
            netAmount,
          },
        ],
        { session },
      );
      return request;
    });
  }

  async getWithdrawals(options: IOptions, status: unknown, userId?: string) {
    if (
      status !== 'all' &&
      status !== 'pending' &&
      status !== 'paid' &&
      status !== 'rejected'
    ) {
      throw new BadRequestException('Invalid withdrawal status');
    }
    const filter = {
      ...(status === 'all' ? {} : { status }),
      ...(userId ? { userId } : {}),
    };
    const { skip, limit, page } = this.getPagination(options);
    const data = await this.withdrawals
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit);
    const total = await this.withdrawals.countDocuments(filter);
    return { data, meta: { total, page, limit } };
  }

  async markPaid(id: string, adminId: string, reference: string) {
    await this.withdrawals.init();
    try {
      return await this.reviewWithdrawal(id, adminId, {
        status: 'paid',
        paymentReference: reference.trim().toUpperCase(),
      });
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw new ConflictException('Payment reference already used');
      }
      throw error;
    }
  }

  rejectWithdrawal(id: string, adminId: string, note?: string) {
    return this.reviewWithdrawal(id, adminId, {
      status: 'rejected',
      note: note?.trim(),
    });
  }

  private async reviewWithdrawal(
    id: string,
    adminId: string,
    update: Partial<Withdrawal>,
  ) {
    const result = await this.withdrawals.findOneAndUpdate(
      { _id: id, status: 'pending' },
      { $set: { ...update, reviewedBy: adminId, reviewedAt: new Date() } },
      { new: true },
    );
    if (!result) throw new ConflictException('Withdrawal is not pending');
    return result;
  }

  private getPagination(options: IOptions) {
    const pagination = paginationHelper(options);
    const { skip, limit } = pagination;
    if (
      !Number.isSafeInteger(skip) ||
      skip < 0 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      throw new BadRequestException('Invalid pagination');
    }
    return pagination;
  }
}
