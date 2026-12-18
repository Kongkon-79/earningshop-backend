import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Order } from '../order/entities/order.entity';
import { OtherWorkSubmission } from '../other-work/other-work.entity';
import { PackagePurchase } from '../package/entities/package-purchase.entity';
import { ResellSubmission } from '../reselling/reselling.entity';
import { TaskSubmission } from '../task/entities/task-submission.entity';
import { WalletTransaction } from '../task/entities/wallet-transaction.entity';
import { User } from '../user/entities/user.entity';
import { IncomeEntry } from '../wallet/income-entry.entity';
import {
  GenerationCommission,
  WalletAdjustment,
  Withdrawal,
} from '../wallet/wallet.entity';
import { WalletService } from '../wallet/wallet.service';

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(TaskSubmission.name)
    private readonly submissions: Model<TaskSubmission>,
    @InjectModel(OtherWorkSubmission.name)
    private readonly otherWorks: Model<OtherWorkSubmission>,
    @InjectModel(ResellSubmission.name)
    private readonly resells: Model<ResellSubmission>,
    @InjectModel(PackagePurchase.name)
    private readonly purchases: Model<PackagePurchase>,
    @InjectModel(Order.name) private readonly orders: Model<Order>,
    @InjectModel(Withdrawal.name)
    private readonly withdrawals: Model<Withdrawal>,
    @InjectModel(WalletTransaction.name)
    private readonly walletTransactions: Model<WalletTransaction>,
    @InjectModel(GenerationCommission.name)
    private readonly commissions: Model<GenerationCommission>,
    @InjectModel(WalletAdjustment.name)
    private readonly adjustments: Model<WalletAdjustment>,
    @InjectModel(IncomeEntry.name)
    private readonly incomes: Model<IncomeEntry>,
    private readonly walletService: WalletService,
  ) {}

  async getOverview() {
    const [
      totalUsers,
      pendingSubmissions,
      pendingOtherWork,
      pendingReselling,
      pendingPackagePurchases,
      pendingOrders,
      pendingWithdrawals,
    ] = await Promise.all([
      this.users.countDocuments({ role: 'user' }),
      this.submissions.countDocuments({ status: 'pending' }),
      this.otherWorks.countDocuments({ status: 'pending' }),
      this.resells.countDocuments({ status: 'pending' }),
      this.purchases.countDocuments({ status: 'pending' }),
      this.orders.countDocuments({ orderStatus: 'pending' }),
      this.withdrawals.countDocuments({ status: 'pending' }),
    ]);
    return {
      totalUsers,
      pendingSubmissions,
      pendingOtherWork,
      pendingReselling,
      pendingPackagePurchases,
      pendingOrders,
      pendingWithdrawals,
    };
  }

  async getReport() {
    const [
      wallet,
      approvedSubmissions,
      taskRewardCount,
      generationCommissionCount,
      referralBonusCount,
      pendingWithdrawalCount,
      paidWithdrawals,
      rejectedWithdrawalCount,
      adjustmentCreditCount,
      adjustmentDebitCount,
      orderPayments,
      packagePayments,
    ] = await Promise.all([
      this.walletService.getBalance(),
      this.submissions.countDocuments({ status: 'approved' }),
      this.walletTransactions.countDocuments({ type: 'task_reward' }),
      this.commissions.countDocuments(),
      this.commissions.countDocuments({ level: 1 }),
      this.withdrawals.countDocuments({ status: 'pending' }),
      this.withdrawals.countDocuments({ status: 'paid' }),
      this.withdrawals.countDocuments({ status: 'rejected' }),
      this.adjustments.countDocuments({ type: 'credit' }),
      this.adjustments.countDocuments({ type: 'debit' }),
      this.orders.aggregate<{ total: number }>([
        {
          $match: {
            paymentStatus: 'verified',
            orderStatus: { $ne: 'cancelled' },
            paymentMethod: { $ne: 'token' },
          },
        },
        { $group: { _id: null, total: { $sum: '$totalPrice' } } },
      ]),
      this.purchases.aggregate<{ total: number }>([
        { $match: { status: 'active' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
    ]);

    const [packageSplit] = await this.purchases.aggregate<{
      referral: number;
      generation: number;
      subAdmin: number;
      company: number;
    }>([
      { $match: { status: 'active' } },
      {
        $group: {
          _id: null,
          referral: { $sum: { $ifNull: ['$distribution.referral', 0] } },
          generation: { $sum: { $ifNull: ['$distribution.generation', 0] } },
          subAdmin: { $sum: { $ifNull: ['$distribution.subAdmin', 0] } },
          // Old activations (before the split was stored) count fully as company.
          company: { $sum: { $ifNull: ['$distribution.company', '$amount'] } },
        },
      },
    ]);
    const [orderWalletCharges] = await this.incomes.aggregate<{
      total: number;
    }>([
      { $match: { type: 'order_payment' } },
      {
        $lookup: {
          from: this.orders.collection.name,
          localField: 'sourceId',
          foreignField: '_id',
          pipeline: [{ $project: { orderStatus: 1 } }],
          as: 'order',
        },
      },
      { $match: { 'order.orderStatus': { $ne: 'cancelled' } } },
      { $group: { _id: null, total: { $sum: '$serviceCharge' } } },
    ]);
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const packageCompanyProfit = packageSplit?.company ?? 0;
    const withdrawalCharges = wallet.withdrawalServiceCharges ?? 0;
    const walletOrderCharges = orderWalletCharges?.total ?? 0;
    const subAdmins = await this.users.countDocuments({ isSubAdmin: true });

    return {
      ...wallet,
      approvedSubmissions,
      paidWithdrawalCount: paidWithdrawals,
      verifiedOrderPayments: orderPayments[0]?.total ?? 0,
      verifiedPackagePayments: packagePayments[0]?.total ?? 0,
      subAdmins,
      // ---- Company profit (main admin) ----
      profit: {
        packageReferralPaid: packageSplit?.referral ?? 0,
        packageGenerationPaid: packageSplit?.generation ?? 0,
        packageSubAdminPaid: packageSplit?.subAdmin ?? 0,
        packageCompanyProfit,
        withdrawalServiceCharges: withdrawalCharges,
        walletOrderServiceCharges: round2(walletOrderCharges),
        totalCompanyProfit: round2(
          packageCompanyProfit + withdrawalCharges + walletOrderCharges,
        ),
      },
      transactionCounts: {
        taskRewards: taskRewardCount,
        generationCommissions: generationCommissionCount,
        referralBonuses: referralBonusCount,
        pendingWithdrawals: pendingWithdrawalCount,
        paidWithdrawals,
        rejectedWithdrawals: rejectedWithdrawalCount,
        adjustmentCredits: adjustmentCreditCount,
        adjustmentDebits: adjustmentDebitCount,
      },
    };
  }
}
