import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types } from 'mongoose';
import { User } from '../../user/entities/user.entity';
import { Task, TASK_KINDS, type TaskKind } from './task.entity';

@Schema({ timestamps: true })
export class TaskSubmission {
  @Prop({ type: MongoSchema.Types.ObjectId, ref: Task.name, required: true })
  taskId!: Types.ObjectId;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: User.name, required: true })
  userId!: Types.ObjectId;

  @Prop({ required: true })
  taskTitle!: string;

  @Prop({ type: String, enum: TASK_KINDS, default: 'task' })
  kind!: TaskKind;

  @Prop({ required: true })
  reward?: number;

  /** Withdraw amount claimed by the member for permanent work (`kind: 'work'`). */
  @Prop({ min: 0 })
  claimedAmount?: number;

  /** Verified amount credited by admin on approval. */
  @Prop({ min: 0 })
  approvedAmount?: number;

  @Prop()
  imageUrl?: string;

  /** Permanent কাজ: how the member wants the money (bKash, Nagad, Rocket). */
  @Prop({ trim: true })
  paymentMethod?: string;

  /** Permanent কাজ: the member's mobile account number for the payout. */
  @Prop({ trim: true })
  phoneNumber?: string;

  /** Optional wallet address / account / profile link the member used for the work. */
  @Prop({ trim: true, maxlength: 200 })
  walletAddress?: string;

  @Prop({
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
  })
  status!: 'pending' | 'approved' | 'rejected';

  @Prop({ trim: true })
  note?: string;

  @Prop({ type: MongoSchema.Types.ObjectId, ref: User.name })
  reviewedBy?: Types.ObjectId;

  @Prop()
  reviewedAt?: Date;
}

export const TaskSubmissionSchema =
  SchemaFactory.createForClass(TaskSubmission);
// Regular tasks allow 1 submission per user; permanent works allow multiple withdraw submissions.
TaskSubmissionSchema.index(
  { taskId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { kind: 'task' } },
);
TaskSubmissionSchema.index({ kind: 1, status: 1, createdAt: -1, _id: -1 });
TaskSubmissionSchema.index({ status: 1, createdAt: -1, _id: -1 });
