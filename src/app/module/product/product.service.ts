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
import { effectiveResellCommission, productProfit } from './product-profit';

const SEARCH_FIELDS = ['name', 'productCode', 'discription', 'catagory'];

/**
 * Public view of a product: hides the ক্রয় মূল্য and shows the reselling
 * commission members actually earn (fixed ৳, else settings % of profit).
 */
function publicProduct<T extends Partial<Product>>(
  product: T,
  resellCommissionRate: number,
) {
  const { purchasePrice: _hidden, ...rest } = product;
  void _hidden;
  return {
    ...rest,
    resellCommission: effectiveResellCommission(product, resellCommissionRate),
  };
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

    const result = await this.productModel.create({
      ...payload,
      createBy: user._id,
    });

    return result;
  }

  async getAllProduct(params: IFilterParams, options: IOptions) {
    const { page, limit, skip, sortBy, sortOrder } = paginationHelper(options);
    const whereCondication = buildWhereConditions(params, SEARCH_FIELDS);

    const [products, total, { resellCommissionRate }] = await Promise.all([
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
      meta: { page, limit, total },
      data: products.map((product) =>
        publicProduct(product, resellCommissionRate),
      ),
    };
  }

  /** Admin list: includes the hidden ক্রয় মূল্য and the profit breakdown. */
  async getAdminProducts(params: IFilterParams, options: IOptions) {
    const { page, limit, skip, sortBy, sortOrder } = paginationHelper(options);
    const whereCondication = buildWhereConditions(params, SEARCH_FIELDS);

    const [products, total, settings] = await Promise.all([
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

    const { purchaseRewardRate, resellCommissionRate } = settings;
    return {
      meta: { page, limit, total, purchaseRewardRate, resellCommissionRate },
      data: products.map((product) => ({
        ...product,
        profit: productProfit(
          product,
          purchaseRewardRate,
          resellCommissionRate,
        ),
      })),
    };
  }

  /** Admin detail: includes the hidden ক্রয় মূল্য and the profit breakdown. */
  async getAdminProduct(id: string) {
    const [product, { purchaseRewardRate, resellCommissionRate }] =
      await Promise.all([
        this.productModel.findById(id).select('+purchasePrice').lean(),
        this.settings.get(),
      ]);
    if (!product) {
      throw new NotFoundException('Product is not found');
    }
    return {
      ...product,
      profit: productProfit(product, purchaseRewardRate, resellCommissionRate),
    };
  }

  async getSingleProduct(id: string) {
    const [result, { resellCommissionRate }] = await Promise.all([
      this.productModel.findById(id).select('+purchasePrice').lean(),
      this.settings.get(),
    ]);
    if (!result) {
      throw new NotFoundException('Product is not found');
    }
    return publicProduct(result, resellCommissionRate);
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
