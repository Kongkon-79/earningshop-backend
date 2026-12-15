import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { HydratedDocument, Types } from 'mongoose';
import { User } from '../../user/entities/user.entity';

export type TaskDocument = HydratedDocument<Task>;

/**
 * task – admin's own task with a deadline ("টাস্ক").
 * work – outside work kept open permanently, no deadline ("কাজ").
 * Old documents without `kind` are tasks.
 */
export const TASK_KINDS = ['task', 'work'] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

/** Mongo filter for a kind (legacy docs without `kind` count as task). */
export function kindFilter(kind: unknown) {
  if (kind === 'work') return { kind: 'work' };
  if (kind === 'task') return { kind: { $ne: 'work' } };
  return {};
}

/** Open now: permanent work, or a task whose deadline has not passed. */
export function openNowFilter() {
  return {
    $or: [{ kind: 'work' }, { deadlineAt: { $gte: new Date() } }],
  };
}

/**
 * Has a free slot: no limit (quantity empty/0), or fewer pending+approved
 * submissions than the limit.
 */
export function slotsOpenFilter() {
  return {
    $or: [
      { quantity: { $in: [null, 0] } },
      { $expr: { $lt: [{ $ifNull: ['$usedSlots', 0] }, '$quantity'] } },
    ],
  };
}

@Schema({ timestamps: true })
export class Task {
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: User.name })
  createBy!: Types.ObjectId;

  @Prop()
  title!: string;

  @Prop()
  description!: string;

  @Prop()
  instructions!: string;

  @Prop()
  reward!: number;

  @Prop({ type: String, enum: TASK_KINDS, default: 'task' })
  kind!: TaskKind;

  /** Required for `task`, empty for permanent `work`. */
  @Prop()
  deadlineAt?: Date;

  @Prop()
  image?: string;

  /** Withdraw wallet number for this work, shown to members. */
  @Prop({ trim: true, default: '' })
  walletNumber?: string;

  /** How many members may take it (e.g. 1010 for 1000 followers). 0 = no limit. */
  @Prop({ default: 0, min: 0 })
  quantity?: number;

  /** Pending + approved submissions; a rejection frees the slot. */
  @Prop({ default: 0, min: 0 })
  usedSlots?: number;

  @Prop({ default: null })
  videoUrl?: string;

  @Prop({ default: null })
  url?: string;

  @Prop({
    type: String,
    default: 'active',
  })
  status!: string;

  @Prop()
  archivedAt?: Date;
}

export const TaskSchema = SchemaFactory.createForClass(Task);
