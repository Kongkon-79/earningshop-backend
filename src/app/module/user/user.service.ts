import {
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { isValidObjectId, Model, mongo } from 'mongoose';
import { randomBytes } from 'node:crypto';
import config from 'src/app/config';
import buildWhereConditions from 'src/app/helpers/buildWhereConditions';
import { fileUpload } from 'src/app/helpers/fileUploder';
import paginationHelper, { IOptions } from 'src/app/helpers/pagenation';
import { IFilterParams } from 'src/app/helpers/pick';
import { CreateUserDto } from './dto/create-user.dto';
import { InviteAdminDto } from './dto/invite-admin.dto';
import sendMailer from 'src/app/helpers/sendMailer';
import { adminCredentialsEmail } from 'src/app/helpers/email-templates';
import { UpdateUserDto } from './dto/update-user.dto';
import { User, UserDocument } from './entities/user.entity';

const userSearchAbleFields = [
  'fullName',
  'email',
  'role',
  'gender',
  'phoneNumber',
  'country',
  'city',
  'address',
  'status',
];

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) {}

  async createUser(createUserDto: CreateUserDto, file?: Express.Multer.File) {
    const user = await this.userModel.findOne({ email: createUserDto.email });
    if (user) {
      throw new HttpException('User already exists', 400);
    }
    if (file) {
      const uploadedFile = await fileUpload.uploadToCloudinary(file);
      createUserDto.profilePicture = uploadedFile.url;
    }
    const createdUser = await this.userModel.create(createUserDto);
    return createdUser;
  }

  async inviteAdmin({ email }: InviteAdminDto, actorId: string) {
    const actor = await this.userModel.exists({
      _id: actorId,
      role: 'superadmin',
      status: 'active',
    });
    if (!actor)
      throw new ForbiddenException('Active superadmin account required');

    const normalizedEmail = email.trim().toLowerCase();
    await this.userModel.init();
    if (await this.userModel.exists({ email: normalizedEmail })) {
      throw new ConflictException('An account with this email already exists');
    }

    const localPart = normalizedEmail.split('@')[0] ?? '';
    const fullName =
      localPart
        .replace(/[._+-]+/g, ' ')
        .trim()
        .slice(0, 80) || 'Admin';
    const password = randomBytes(24).toString('base64url');
    let createdUser: UserDocument | undefined;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const referralCode = 'RH-' + randomBytes(6).toString('hex').toUpperCase();
      try {
        createdUser = await this.userModel.create({
          fullName,
          email: normalizedEmail,
          password,
          role: 'admin',
          status: 'active',
          referralCode,
        });
        break;
      } catch (error) {
        if (error instanceof mongo.MongoServerError && error.code === 11000) {
          if (error.keyPattern?.referralCode && attempt < 2) continue;
          throw new ConflictException(
            'An account with this email already exists',
          );
        }
        throw error;
      }
    }

    if (!createdUser) {
      throw new ConflictException('Could not generate a unique referral code');
    }
    const loginUrl = new URL('/login', config.adminDashboardUrl).toString();
    const emailContent = adminCredentialsEmail({
      fullName,
      email: normalizedEmail,
      password,
      loginUrl,
    });

    try {
      await sendMailer(
        normalizedEmail,
        'আপনার Earningshopltd admin অ্যাকাউন্ট',
        emailContent.html,
        emailContent.text,
      );
    } catch (error) {
      try {
        await this.userModel.deleteOne({
          _id: createdUser._id,
          password: createdUser.password,
          role: 'admin',
        });
      } catch (rollbackError) {
        this.logger.error(
          'Failed to roll back an admin invitation after an email failure',
          rollbackError instanceof Error ? rollbackError.stack : undefined,
        );
      }
      this.logger.warn('Admin invitation email could not be sent');
      throw new ServiceUnavailableException(
        'The admin account could not be activated because the credentials email could not be sent. Please try again.',
      );
    }

    return {
      _id: createdUser._id,
      fullName: createdUser.fullName,
      email: createdUser.email,
      role: createdUser.role,
      status: createdUser.status,
    };
  }
  async getAllUser(params: IFilterParams, options: IOptions) {
    const { limit, page, skip, sortBy, sortOrder } = paginationHelper(options);
    const whereConditions = buildWhereConditions(params, userSearchAbleFields);

    const total = await this.userModel.countDocuments(whereConditions);
    const users = await this.userModel
      .find(whereConditions)
      .skip(skip)
      .limit(limit)
      .sort({ [sortBy]: sortOrder });

    return {
      meta: {
        page,
        limit,
        total,
      },
      data: users,
    };
  }

  async getSingleUser(id: string) {
    const user = await this.userModel.findById(id);
    if (!user) {
      throw new HttpException('User not found', 404);
    }
    return user;
  }

  async updateUser(
    id: string,
    updateUserDto: UpdateUserDto,
    file?: Express.Multer.File,
  ) {
    const user = await this.userModel.findById(id);
    if (!user) {
      throw new HttpException('User not found', 404);
    }
    const payload = { ...updateUserDto };
    if (file) {
      const uploadedFile = await fileUpload.uploadToCloudinary(file);
      payload.profilePicture = uploadedFile.url;
    }
    if (payload.password) {
      payload.password = await bcrypt.hash(
        payload.password,
        Number(config.bcryptSaltRounds),
      );
    }
    const updatedUser = await this.userModel.findByIdAndUpdate(id, payload, {
      new: true,
    });
    return updatedUser;
  }

  async deleteUser(id: string) {
    const user = await this.userModel.findById(id);
    if (!user) {
      throw new HttpException('User not found', 404);
    }
    const result = await this.userModel.findByIdAndDelete(id);
    return result;
  }

  async getProfile(id: string) {
    const result = await this.userModel.findById(id);
    if (!result) {
      throw new HttpException('User not found', 404);
    }
    // "Permanent member" = has at least one activated package.
    const isPermanentMember = Boolean(
      await this.userModel.db
        .collection('packagepurchases')
        .findOne(
          { userId: result._id, status: 'active' },
          { projection: { _id: 1 } },
        ),
    );
    return { ...result.toObject(), isPermanentMember };
  }

  /**
   * Superadmin turns an existing active member into an admin. The member
   * keeps their email and password and can then log in to the dashboard.
   */
  async promoteToAdmin(id: string, actorId: string) {
    const actor = await this.userModel.exists({
      _id: actorId,
      role: 'superadmin',
      status: 'active',
    });
    if (!actor)
      throw new ForbiddenException('Active superadmin account required');
    if (!isValidObjectId(id)) throw new HttpException('User not found', 404);

    const user = await this.userModel.findOneAndUpdate(
      { _id: id, role: 'user', status: 'active' },
      { $set: { role: 'admin', isSubAdmin: false } },
      { new: true },
    );
    if (!user) {
      const exists = await this.userModel.exists({ _id: id });
      if (!exists) throw new HttpException('User not found', 404);
      throw new ConflictException('Only an active member can be made admin');
    }
    return {
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      status: user.status,
    };
  }

  async setSubAdmin(id: string, isSubAdmin: boolean) {
    const user = await this.userModel.findOneAndUpdate(
      { _id: id, role: 'user' },
      { $set: { isSubAdmin } },
      { new: true },
    );
    if (!user) throw new HttpException('User not found', 404);
    return user;
  }

  async updateMyProfile(
    id: string,
    updateUserDto: UpdateUserDto,
    file?: Express.Multer.File,
  ) {
    const user = await this.userModel.findById(id);
    if (!user) {
      throw new HttpException('User not found', 404);
    }

    const safeUpdates = { ...updateUserDto };
    delete safeUpdates.role;
    delete safeUpdates.status;
    delete safeUpdates.password;
    delete safeUpdates.otp;
    delete safeUpdates.otpExpiry;
    delete safeUpdates.verifiedForget;

    if (file) {
      const uploadedFile = await fileUpload.uploadToCloudinary(file);
      safeUpdates.profilePicture = uploadedFile.url;
    }

    const result = await this.userModel.findByIdAndUpdate(id, safeUpdates, {
      new: true,
    });
    return result;
  }
}
