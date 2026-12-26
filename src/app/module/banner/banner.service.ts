import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import buildWhereConditions from 'src/app/helpers/buildWhereConditions';
import { fileUpload } from 'src/app/helpers/fileUploder';
import paginationHelper, { IOptions } from 'src/app/helpers/pagenation';
import { IFilterParams } from 'src/app/helpers/pick';
import { User, UserDocument } from '../user/entities/user.entity';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import {
  Banner,
  BannerDocument,
  type BannerPlacement,
} from './entities/banner.entity';

const bannerSearchableFields = ['heading', 'description'];

@Injectable()
export class BannerService {
  constructor(
    @InjectModel(Banner.name)
    private readonly bannerModel: Model<BannerDocument>,
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
  ) {}

  async CreateBanner(
    adminId: string,
    payload: CreateBannerDto,
    file?: Express.Multer.File,
  ) {
    const admin = await this.userModel.findById(adminId);
    if (!admin) {
      throw new NotFoundException('Admin user not found');
    }
    if (admin.role !== 'admin' && admin.role !== 'superadmin') {
      throw new UnauthorizedException(
        'Only admin or superadmin can create banner',
      );
    }

    let image = payload.image;
    if (file) {
      const { url } = await fileUpload.uploadToCloudinary(file, 'image');
      image = url;
    }

    const result = await this.bannerModel.create({
      ...payload,
      ...(image ? { image } : {}),
      adminId: admin._id,
    });

    return result;
  }

  async getAllBanners(
    params: IFilterParams,
    options: IOptions,
    placement?: Exclude<BannerPlacement, 'both'>,
  ) {
    const { limit, page, skip, sortBy, sortOrder } = paginationHelper(options);
    const searchCondition = buildWhereConditions(
      params,
      bannerSearchableFields,
    );
    // 'both' shows everywhere; old records without the field are dashboard.
    const placementCondition =
      placement === 'home'
        ? { placement: { $in: ['home', 'both'] } }
        : placement === 'dashboard'
          ? {
              $or: [
                { placement: { $in: ['dashboard', 'both'] } },
                { placement: { $exists: false } },
              ],
            }
          : {};
    const whereCondition = { $and: [searchCondition, placementCondition] };

    const [data, total] = await Promise.all([
      this.bannerModel
        .find(whereCondition)
        .sort({ [sortBy]: sortOrder })
        .skip(skip)
        .limit(limit),
      this.bannerModel.countDocuments(whereCondition),
    ]);

    return {
      meta: { page, limit, total },
      data,
    };
  }

  async getSingleBanner(id: string) {
    const banner = await this.bannerModel.findById(id);
    if (!banner) {
      throw new NotFoundException('Banner not found');
    }
    return banner;
  }

  async updateBanner(
    id: string,
    payload: UpdateBannerDto,
    file?: Express.Multer.File,
  ) {
    const existing = await this.bannerModel.findById(id);
    if (!existing) {
      throw new NotFoundException('Banner not found');
    }

    let image = payload.image;
    if (file) {
      const { url } = await fileUpload.uploadToCloudinary(file, 'image');
      image = url;
    }

    const updated = await this.bannerModel.findByIdAndUpdate(
      id,
      {
        $set: {
          ...payload,
          ...(image ? { image } : {}),
        },
      },
      { new: true, runValidators: true },
    );
    return updated;
  }

  async deleteBanner(id: string) {
    const deleted = await this.bannerModel.findByIdAndDelete(id);
    if (!deleted) {
      throw new NotFoundException('Banner not found');
    }
    return deleted;
  }
}
