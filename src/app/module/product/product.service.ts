import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { User, UserDocument } from '../user/entities/user.entity';
import { Model } from 'mongoose';
import { Product, ProductDocument } from './entities/product.entity';
import { CreateProductDto } from './dto/create-product.dto';
import { fileUpload } from 'src/app/helpers/fileUploder';
import { IFilterParams } from 'src/app/helpers/pick';
import paginationHelper, { IOptions } from 'src/app/helpers/pagenation';
import buildWhereConditions from 'src/app/helpers/buildWhereConditions';
import { SettingsService } from '../settings/settings.service';
import { productProfit } from './product-profit';

const round2 = (value: number) => Math.round(value * 100) / 100;
const finiteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** If a % commission is set, turn it into the ৳ amount for the selling price. */
function applyResellPercent(
  payload: Partial<CreateProductDto>,
  existing?: Partial<Product> | null,
) {
  const percent =
    payload.resellCommissionPercent ?? existing?.resellCommissionPercent;
  if (!finiteNumber(percent) || percent <= 0) return;
  const salePrice = [
    payload.discountPrice,
    existing?.discountPrice,
    payload.orginalPrice,
    existing?.orginalPrice,
  ].find((price) => finiteNumber(price) && price > 0);
  if (salePrice === undefined) return;
  payload.resellCommission = round2((salePrice * percent) / 100);
}

@Injectable()
export class ProductService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
    private readonly settings: SettingsService,
  ) {}

  async createProduct(
    userId: string,
    payload: CreateProductDto,
    files?: Express.Multer.File[],
  ) {
    const user = await this.userModel.findById(userId);
    if (!user) {
      throw new NotFoundException('User is not found');
    }

    if (files?.length) {
      const images = await Promise.all(
        files.map((file) => fileUpload.uploadToCloudinary(file, 'image')),
      );
      payload.image = images.map(({ url }) => url);
    }
    applyResellPercent(payload);

    const result = await this.productModel.create({
      ...payload,
      createBy: user._id,
    });

    return result;
  }

  async getAllProduct(params: IFilterParams, options: IOptions) {
    const { page, limit, skip, sortBy, sortOrder } = paginationHelper(options);
    const whereCondication = buildWhereConditions(params, [
      'name',
      'discription',
      'catagory',
      'status',
    ]);

    const result = await this.productModel
      .find(whereCondication)
      .skip(skip)
      .limit(limit)
      .sort({ [sortBy]: sortOrder });
    const total = await this.productModel.countDocuments(whereCondication);
    return {
      meta: { page, limit, total },
      data: result,
    };
  }

  /** Admin list: includes the hidden ক্রয় মূল্য and the profit breakdown. */
  async getAdminProducts(params: IFilterParams, options: IOptions) {
    const { page, limit, skip, sortBy, sortOrder } = paginationHelper(options);
    const whereCondication = buildWhereConditions(params, [
      'name',
      'discription',
      'catagory',
      'status',
    ]);

    const [products, total, { purchaseRewardRate }] = await Promise.all([
      this.productModel
        .find(whereCondication)
        .select('+purchasePrice')
        .skip(skip)
        .limit(limit)
        .sort({ [sortBy]: sortOrder })
        .lean(),
      this.productModel.countDocuments(whereCondication),
      this.settings.get(),
    ]);

    return {
      meta: { page, limit, total, purchaseRewardRate },
      data: products.map((product) => ({
        ...product,
        profit: productProfit(product, purchaseRewardRate),
      })),
    };
  }

  /** Admin detail: includes the hidden ক্রয় মূল্য and the profit breakdown. */
  async getAdminProduct(id: string) {
    const [product, { purchaseRewardRate }] = await Promise.all([
      this.productModel.findById(id).select('+purchasePrice').lean(),
      this.settings.get(),
    ]);
    if (!product) {
      throw new NotFoundException('Product is not found');
    }
    return {
      ...product,
      profit: productProfit(product, purchaseRewardRate),
    };
  }

  async getSingleProduct(id: string) {
    const result = await this.productModel.findById(id);
    if (!result) {
      throw new NotFoundException('Product is not found');
    }
    return result;
  }

  async updateProduct(
    id: string,
    payload: Partial<CreateProductDto>,
    files?: Express.Multer.File[],
  ) {
    const existingProduct = await this.productModel.findById(id);
    if (!existingProduct) {
      throw new NotFoundException('Product is not found');
    }

    if (files?.length) {
      const images = await Promise.all(
        files.map((file) => fileUpload.uploadToCloudinary(file, 'image')),
      );
      payload.image = images.map(({ url }) => url);
    }
    applyResellPercent(payload, existingProduct);

    const result = await this.productModel.findByIdAndUpdate(id, payload, {
      new: true,
    });
    return result;
  }

  async deleteProduct(id: string) {
    const existingProduct = await this.productModel.findById(id);
    if (!existingProduct) {
      throw new NotFoundException('Product is not found');
    }
    await this.productModel.findByIdAndDelete(id);
    return 'Product deleted successfully';
  }
}
