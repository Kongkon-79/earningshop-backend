import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';
import { User } from '../user/entities/user.entity';

export const RESELL_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type ResellStatus = (typeof RESELL_STATUSES)[number];

/**
 * Client: the member sells a product on their own, the company books the
 * parcel. Member submits product code + screenshot; when the sale is
 * confirmed the admin credits a share of the profit (reselling income).
 */
@Schema({ timestamps: true })
export class ResellSubmission {
  @Prop({
    type: MongoSchema.Types.ObjectId,
    ref: User.name,
    required: true,
    index: true,
  })
  userId!: Types.ObjectId;

  @Prop({ required: true, trim: true, uppercase: true })
  productCode!: string;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: 'Product' })
  productId?: Types.ObjectId;

  @Prop()
  productName?: string;

  @Prop({ required: true })
  screenshotUrl!: string;

  @Prop({ trim: true })
  customerName?: string;

  @Prop({ trim: true })
  customerPhone?: string;

  @Prop({ trim: true })
  customerAddress?: string;

  @Prop({ min: 1, default: 1 })
  quantity!: number;

  @Prop({ trim: true })
  note?: string;

  @Prop({ type: String, enum: RESELL_STATUSES, default: 'pending' })
  status!: ResellStatus;

  /** Income credited to the member on approval. */
  @Prop({ min: 0 })
  rewardAmount?: number;

  @Prop({ trim: true })
  adminNote?: string;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: User.name })
  reviewedBy?: Types.ObjectId;

  @Prop()
  reviewedAt?: Date;
}

export const ResellSubmissionSchema =
  SchemaFactory.createForClass(ResellSubmission);
ResellSubmissionSchema.index({ status: 1, createdAt: -1 });
