import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';
import { User } from '../user/entities/user.entity';

export const OTHER_WORK_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type OtherWorkStatus = (typeof OTHER_WORK_STATUSES)[number];

/**
 * Client: income a member earns from other work outside the site. The member
 * submits a screenshot of the money withdrawn from that work; the admin checks
 * it and, on the same screen, adds the amount to the member's balance.
 */
@Schema({ timestamps: true })
export class OtherWorkSubmission {
  @Prop({
    type: MongoSchema.Types.ObjectId,
    ref: User.name,
    required: true,
    index: true,
  })
  userId!: Types.ObjectId;

  /** What the work was (platform / job name). */
  @Prop({ required: true, trim: true })
  workName!: string;

  /** Amount the member says they withdrew (admin decides the final amount). */
  @Prop({ min: 0 })
  claimedAmount?: number;

  @Prop({ required: true })
  screenshotUrl!: string;

  @Prop({ trim: true })
  note?: string;

  @Prop({ type: String, enum: OTHER_WORK_STATUSES, default: 'pending' })
  status!: OtherWorkStatus;

  /** Balance added to the member on approval. */
  @Prop({ min: 0 })
  approvedAmount?: number;

  @Prop({ trim: true })
  adminNote?: string;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: User.name })
  reviewedBy?: Types.ObjectId;

  @Prop()
  reviewedAt?: Date;
}

export const OtherWorkSubmissionSchema =
  SchemaFactory.createForClass(OtherWorkSubmission);
OtherWorkSubmissionSchema.index({ status: 1, createdAt: -1 });
