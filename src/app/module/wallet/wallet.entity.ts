import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';
import { User } from '../user/entities/user.entity';

export const WITHDRAWAL_STATUSES = ['pending', 'paid', 'rejected'] as const;
export type WithdrawalStatus = (typeof WITHDRAWAL_STATUSES)[number];
export const WITHDRAWAL_SERVICE_CHARGE_RATE = 7;
/** Client spec: Hand Cash, Bkash, Nagad, Rocket, Mobile Recharge. */
export const WITHDRAWAL_METHODS = [
  'hand_cash',
  'bkash',
  'nagad',
  'rocket',
  'mobile_recharge',
] as const;
export type WithdrawalMethod = (typeof WITHDRAWAL_METHODS)[number];
/**
 * main = all incomes; token = shopping token (2% purchase reward);
 * work = permanent কাজ payout, created by the system when the super admin
 * approves a withdraw screenshot (no service charge, paid straight out).
 */
export const WITHDRAWAL_SOURCES = ['main', 'token', 'work'] as const;
export type WithdrawalSource = (typeof WITHDRAWAL_SOURCES)[number];
/** Sources a member may pick on the withdraw page. */
export const USER_WITHDRAWAL_SOURCES = ['main', 'token'] as const;
export type UserWithdrawalSource = (typeof USER_WITHDRAWAL_SOURCES)[number];

@Schema({ timestamps: true })
export class Withdrawal {
  @Prop({ type: MongoSchema.Types.ObjectId, ref: User.name, required: true })
  userId!: Types.ObjectId;

  @Prop({ required: true })
  amount!: number;

  @Prop({ type: String, enum: WITHDRAWAL_SOURCES, default: 'main' })
  source!: WithdrawalSource;

  @Prop({ default: WITHDRAWAL_SERVICE_CHARGE_RATE, min: 0, max: 100 })
  serviceChargeRate!: number;

  @Prop({ default: 0, min: 0 })
  serviceCharge!: number;

  @Prop({ min: 0 })
  netAmount?: number;

  @Prop({ type: String, enum: WITHDRAWAL_METHODS, required: true })
  paymentMethod!: string;

  @Prop({ required: true })
  phoneNumber!: string;

  @Prop({ type: String, enum: WITHDRAWAL_STATUSES, default: 'pending' })
  status!: WithdrawalStatus;

  @Prop()
  paymentReference?: string;

  @Prop()
  note?: string;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: User.name })
  reviewedBy?: Types.ObjectId;

  @Prop()
  reviewedAt?: Date;
}

export const WithdrawalSchema = SchemaFactory.createForClass(Withdrawal);
WithdrawalSchema.index({ userId: 1, status: 1, createdAt: -1 });
WithdrawalSchema.index({ status: 1, createdAt: -1 });
WithdrawalSchema.index(
  { paymentMethod: 1, paymentReference: 1 },
  {
    unique: true,
    partialFilterExpression: { paymentReference: { $type: 'string' } },
  },
);

@Schema({ timestamps: true })
export class GenerationCommission {
  @Prop({
    type: MongoSchema.Types.ObjectId,
    ref: User.name,
    required: true,
    index: true,
  })
  userId!: Types.ObjectId;

  @Prop({
    type: MongoSchema.Types.ObjectId,
    ref: 'PackagePurchase',
    required: true,
  })
  packagePurchaseId!: Types.ObjectId;

  @Prop({ min: 1, max: 5 })
  level?: number;

  @Prop({ required: true, min: 0 })
  amount!: number;
}

export const GenerationCommissionSchema =
  SchemaFactory.createForClass(GenerationCommission);
GenerationCommissionSchema.index(
  { packagePurchaseId: 1, userId: 1 },
  { unique: true },
);

export const ADJUSTMENT_TYPES = ['credit', 'debit'] as const;
export type AdjustmentType = (typeof ADJUSTMENT_TYPES)[number];

@Schema({ timestamps: true })
export class WalletAdjustment {
  @Prop({
    type: MongoSchema.Types.ObjectId,
    ref: User.name,
    required: true,
    index: true,
  })
  userId!: Types.ObjectId;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: User.name, required: true })
  adminId!: Types.ObjectId;

  @Prop({ type: String, enum: ADJUSTMENT_TYPES, required: true })
  type!: AdjustmentType;

  @Prop({ required: true, min: 0.01 })
  amount!: number;

  @Prop({ trim: true })
  note?: string;
}

export const WalletAdjustmentSchema =
  SchemaFactory.createForClass(WalletAdjustment);
WalletAdjustmentSchema.index({ userId: 1, createdAt: -1 });
