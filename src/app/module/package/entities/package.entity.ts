import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongoSchema, Types } from 'mongoose';
import { User } from '../../user/entities/user.entity';

export const PACKAGE_STATUSES = ['active', 'inactive'] as const;
export type PackageStatus = (typeof PACKAGE_STATUSES)[number];
export type PackageDocument = HydratedDocument<Package>;

@Schema({ timestamps: true })
export class Package {
  @Prop({ type: MongoSchema.Types.ObjectId, ref: User.name, required: true })
  createBy!: Types.ObjectId;

  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ required: true, min: 0.01 })
  price!: number;

  @Prop({ required: true, min: 0, max: 5 })
  generationCount!: number;

  @Prop({ required: true, min: 0 })
  perGeneration!: number;

  /** Paid to the direct referrer (sponsor) on activation. Client: 30৳ */
  @Prop({ default: 30, min: 0 })
  referralBonus!: number;

  /** Paid to the nearest sub-admin in the upline. Client: 7৳ */
  @Prop({ default: 7, min: 0 })
  subAdminBonus!: number;

  @Prop({ type: String, enum: PACKAGE_STATUSES, default: 'active' })
  status!: PackageStatus;
}

export const PackageSchema = SchemaFactory.createForClass(Package);
