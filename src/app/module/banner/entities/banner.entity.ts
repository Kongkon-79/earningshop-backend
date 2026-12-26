import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { HydratedDocument, Types } from 'mongoose';

export type BannerDocument = HydratedDocument<Banner>;

/** Where a slide shows. Records saved before this field = 'dashboard'. */
export const BANNER_PLACEMENTS = ['dashboard', 'home', 'both'] as const;
export type BannerPlacement = (typeof BANNER_PLACEMENTS)[number];

@Schema({ timestamps: true })
export class Banner {
  @Prop()
  image?: string;

  @Prop()
  heading?: string;

  @Prop()
  description?: string;

  @Prop({ type: String, enum: BANNER_PLACEMENTS, default: 'dashboard' })
  placement?: BannerPlacement;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true })
  adminId: Types.ObjectId;
}

export const BannerSchema = SchemaFactory.createForClass(Banner);
