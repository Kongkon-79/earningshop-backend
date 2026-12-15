import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';
import { MOBILE_PAYMENT_METHODS } from '../../order/entities/order.entity';
import { User } from '../../user/entities/user.entity';
import { Package } from './package.entity';

export const PACKAGE_PAYMENT_METHODS = [
  ...MOBILE_PAYMENT_METHODS,
  'cod',
] as const;
export type PackagePaymentMethod = (typeof PACKAGE_PAYMENT_METHODS)[number];

@Schema({ timestamps: true })
export class PackagePurchase {
  @Prop({ type: MongoSchema.Types.ObjectId, ref: User.name, required: true })
  userId!: Types.ObjectId;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: Package.name, required: true })
  packageId!: Types.ObjectId;

  @Prop({ required: true })
  packageName!: string;

  @Prop({ required: true })
  amount!: number;

  @Prop({ required: true })
  generationCount!: number;

  @Prop({ required: true })
  perGeneration!: number;

  @Prop()
  referralBonus?: number;

  @Prop()
  subAdminBonus?: number;

  /** Filled on activation: where the package money went. */
  @Prop({
    type: {
      referral: Number,
      generation: Number,
      subAdmin: Number,
      company: Number,
    },
    _id: false,
  })
  distribution?: {
    referral: number;
    generation: number;
    subAdmin: number;
    company: number;
  };

  @Prop({ type: String, enum: PACKAGE_PAYMENT_METHODS, required: true })
  paymentMethod!: PackagePaymentMethod;

  @Prop()
  senderPhone?: string;

  @Prop()
  transactionId?: string;

  @Prop({ trim: true })
  note?: string;

  @Prop({
    type: String,
    enum: ['pending', 'active', 'rejected'],
    default: 'pending',
  })
  status!: 'pending' | 'active' | 'rejected';

  @Prop({ trim: true })
  rejectionNote?: string;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: User.name })
  rejectedBy?: Types.ObjectId;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: User.name })
  approvedBy?: Types.ObjectId;

  @Prop()
  activatedAt?: Date;
}

export const PackagePurchaseSchema =
  SchemaFactory.createForClass(PackagePurchase);
PackagePurchaseSchema.index(
  { paymentMethod: 1, transactionId: 1 },
  {
    unique: true,
    partialFilterExpression: { transactionId: { $type: 'string' } },
  },
);
PackagePurchaseSchema.index({ userId: 1, createdAt: -1 });
PackagePurchaseSchema.index({ status: 1, createdAt: -1 });
