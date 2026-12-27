import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { HydratedDocument, Types } from 'mongoose';
import { User } from '../../user/entities/user.entity';

export type ProductDocument = HydratedDocument<Product>;

@Schema({ timestamps: true })
export class Product {
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: User.name })
  createBy!: Types.ObjectId;

  @Prop()
  name!: string;

  @Prop()
  discription: string;

  @Prop()
  orginalPrice: number;

  @Prop()
  discountPrice: number;

  /**
   * Cost price (ক্রয় মূল্য). Admin-only: hidden from every public query
   * (select: false) and returned only by the admin product endpoints.
   */
  @Prop({ min: 0, select: false })
  purchasePrice?: number;

  @Prop({ default: 0, min: 0 })
  rewardTokens?: number;

  @Prop({ type: Number, min: 1 })
  tokenPrice?: number | null;

  @Prop()
  catagory: string;

  /** Short code members use when submitting a reselling sale. */
  @Prop({ trim: true, uppercase: true, index: true })
  productCode?: string;

  /** Suggested reselling income per unit (admin can change on approval). */
  @Prop({ default: 0, min: 0 })
  resellCommission?: number;

  /**
   * Optional: commission as a % of the selling price. When above 0 the
   * server recalculates resellCommission (৳) from it on every save.
   */
  @Prop({ default: 0, min: 0, max: 100 })
  resellCommissionPercent?: number;

  @Prop({ default: [] })
  image: string[];

  @Prop({ default: 'active' })
  status: string;
}

export const ProductSchema = SchemaFactory.createForClass(Product);
