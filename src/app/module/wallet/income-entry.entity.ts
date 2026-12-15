import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';
import { User } from '../user/entities/user.entity';

/**
 * Wallet ledger for every income/debit that is not a task reward,
 * generation commission, withdrawal or admin adjustment.
 *
 *  referral_income   – direct referrer bonus when a package is activated (30৳)
 *  subadmin_income   – sub-admin bonus for an activation in their downline (7৳)
 *  reselling_income  – admin-approved reselling sale
 *  other_work_income – admin-approved income from other work (screenshot)
 *  purchase_reward   – 2% "token" for a permanent member's delivered order
 *  order_payment     – wallet money used in an order (debit)
 *  order_refund      – wallet money returned when that order is cancelled
 */
export const INCOME_TYPES = [
  'referral_income',
  'subadmin_income',
  'reselling_income',
  'other_work_income',
  'purchase_reward',
  'order_payment',
  'order_refund',
] as const;
export type IncomeType = (typeof INCOME_TYPES)[number];
export const DEBIT_INCOME_TYPES: IncomeType[] = ['order_payment'];

@Schema({ timestamps: true })
export class IncomeEntry {
  @Prop({
    type: MongoSchema.Types.ObjectId,
    ref: User.name,
    required: true,
    index: true,
  })
  userId!: Types.ObjectId;

  @Prop({ type: String, enum: INCOME_TYPES, required: true })
  type!: IncomeType;

  /** Always positive. Direction comes from `type`. */
  @Prop({ required: true, min: 0 })
  amount!: number;

  /** For order_payment: the service charge kept by the company. */
  @Prop({ default: 0, min: 0 })
  serviceCharge!: number;

  /** PackagePurchase / Order / ResellSubmission id that produced this entry. */
  @Prop({ type: MongoSchema.Types.ObjectId })
  sourceId?: Types.ObjectId;

  @Prop({ trim: true })
  note?: string;
}

export const IncomeEntrySchema = SchemaFactory.createForClass(IncomeEntry);
IncomeEntrySchema.index({ userId: 1, type: 1, createdAt: -1 });
// One entry of each type per source per user (idempotency).
IncomeEntrySchema.index(
  { sourceId: 1, userId: 1, type: 1 },
  {
    unique: true,
    partialFilterExpression: { sourceId: { $type: 'objectId' } },
  },
);
