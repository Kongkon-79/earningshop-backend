import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { AppSetting, SETTINGS_KEY } from './settings.entity';
import { UpdateSettingsDto } from './settings.dto';

export type PlatformSettings = {
  serviceChargeRate: number;
  tokenWithdrawChargeRate: number;
  purchaseRewardRate: number;
  resellCommissionRate: number;
  minWithdrawal: number;
  tokenMinWithdrawal: number;
  noticeTitle: string;
  noticeText: string;
  noticeActive: boolean;
  bkashNumber: string;
  nagadNumber: string;
  rocketNumber: string;
};

export type MobilePaymentMethod = 'bkash' | 'nagad' | 'rocket';

const DEFAULTS: PlatformSettings = {
  serviceChargeRate: 7,
  tokenWithdrawChargeRate: 7,
  purchaseRewardRate: 2,
  resellCommissionRate: 30,
  minWithdrawal: 0,
  tokenMinWithdrawal: 50,
  noticeTitle: '',
  noticeText: '',
  noticeActive: false,
  bkashNumber: '',
  nagadNumber: '',
  rocketNumber: '',
};

@Injectable()
export class SettingsService {
  constructor(
    @InjectModel(AppSetting.name)
    private readonly settings: Model<AppSetting>,
  ) {}

  async get(session?: ClientSession): Promise<PlatformSettings> {
    const query = this.settings.findOne({ key: SETTINGS_KEY }).lean();
    if (session) query.session(session);
    const doc = await query;
    return {
      serviceChargeRate: doc?.serviceChargeRate ?? DEFAULTS.serviceChargeRate,
      tokenWithdrawChargeRate:
        doc?.tokenWithdrawChargeRate ?? DEFAULTS.tokenWithdrawChargeRate,
      purchaseRewardRate:
        doc?.purchaseRewardRate ?? DEFAULTS.purchaseRewardRate,
      resellCommissionRate:
        doc?.resellCommissionRate ?? DEFAULTS.resellCommissionRate,
      minWithdrawal: doc?.minWithdrawal ?? DEFAULTS.minWithdrawal,
      tokenMinWithdrawal:
        doc?.tokenMinWithdrawal ?? DEFAULTS.tokenMinWithdrawal,
      noticeTitle: doc?.noticeTitle ?? DEFAULTS.noticeTitle,
      noticeText: doc?.noticeText ?? DEFAULTS.noticeText,
      noticeActive: doc?.noticeActive ?? DEFAULTS.noticeActive,
      bkashNumber: doc?.bkashNumber?.trim() ?? '',
      nagadNumber: doc?.nagadNumber?.trim() ?? '',
      rocketNumber: doc?.rocketNumber?.trim() ?? '',
    };
  }

  /**
   * Receiving numbers, only methods that have one. Super-admin settings win;
   * the old ORDER_<METHOD>_NUMBER env values are a fallback.
   */
  async paymentNumbers(): Promise<
    Array<{ method: MobilePaymentMethod; number: string }>
  > {
    const s = await this.get();
    const all: Array<[MobilePaymentMethod, string]> = [
      ['bkash', s.bkashNumber],
      ['nagad', s.nagadNumber],
      ['rocket', s.rocketNumber],
    ];
    return all
      .map(([method, number]) => ({
        method,
        number:
          number ||
          process.env[`ORDER_${method.toUpperCase()}_NUMBER`]?.trim() ||
          '',
      }))
      .filter((item) => item.number);
  }

  async getPublic() {
    const s = await this.get();
    return {
      serviceChargeRate: s.serviceChargeRate,
      tokenWithdrawChargeRate: s.tokenWithdrawChargeRate,
      purchaseRewardRate: s.purchaseRewardRate,
      resellCommissionRate: s.resellCommissionRate,
      minWithdrawal: s.minWithdrawal,
      tokenMinWithdrawal: s.tokenMinWithdrawal,
      paymentNumbers: await this.paymentNumbers(),
      notice: s.noticeActive
        ? { title: s.noticeTitle, text: s.noticeText }
        : null,
    };
  }

  async update(dto: UpdateSettingsDto) {
    for (const key of ['bkashNumber', 'nagadNumber', 'rocketNumber'] as const) {
      if (dto[key] !== undefined) dto[key] = dto[key].trim();
    }
    await this.settings.findOneAndUpdate(
      { key: SETTINGS_KEY },
      { $set: dto, $setOnInsert: { key: SETTINGS_KEY } },
      { upsert: true, new: true, runValidators: true },
    );
    return this.get();
  }
}
