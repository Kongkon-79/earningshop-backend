import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export const SETTINGS_KEY = 'global';

/**
 * Single platform-wide settings document (key = "global").
 * Super admin edits these from the admin dashboard.
 */
@Schema({ timestamps: true })
export class AppSetting {
  @Prop({ required: true, unique: true, default: SETTINGS_KEY })
  key!: string;

  /** % charged on every withdrawal and on wallet/token use in an order. */
  @Prop({ default: 7, min: 0, max: 100 })
  serviceChargeRate!: number;

  /** % deducted when a member withdraws TOKEN balance (super admin sets). */
  @Prop({ default: 7, min: 0, max: 100 })
  tokenWithdrawChargeRate!: number;

  /** % of product price credited to a permanent member after delivery. */
  @Prop({ default: 2, min: 0, max: 100 })
  purchaseRewardRate!: number;

  /** % of a product's profit (sale − purchase) paid as reselling commission
   * when the product has no fixed ৳ commission. */
  @Prop({ default: 30, min: 0, max: 100 })
  resellCommissionRate!: number;

  /** Minimum withdrawal amount in BDT. */
  @Prop({ default: 0, min: 0 })
  minWithdrawal!: number;

  /** Minimum TOKEN withdrawal in BDT (1 token = ৳1); admin or super admin sets. */
  @Prop({ default: 50, min: 0 })
  tokenMinWithdrawal!: number;

  /** Dashboard notice board. */
  @Prop({ trim: true, default: '' })
  noticeTitle!: string;

  @Prop({ trim: true, default: '' })
  noticeText!: string;

  @Prop({ default: false })
  noticeActive!: boolean;

  /**
   * Receiving numbers for mobile payments (product orders and packages).
   * Super admin only. Empty = that method is hidden at checkout.
   */
  @Prop({ trim: true, default: '' })
  bkashNumber!: string;

  @Prop({ trim: true, default: '' })
  nagadNumber!: string;

  @Prop({ trim: true, default: '' })
  rocketNumber!: string;
}

export const AppSettingSchema = SchemaFactory.createForClass(AppSetting);
