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

  /**
   * Fixed reselling income per unit (৳). 0 means the settings
   * resellCommissionRate % of the profit (sale − purchase) is used.
   */
  @Prop({ default: 0, min: 0 })
  resellCommission?: number;

  @Prop({ default: [] })
  image: string[];

  @Prop({ default: 'active' })
  status: string;
}

export const ProductSchema = SchemaFactory.createForClass(Product);
