import { BadRequestException, HttpException, Injectable } from '@nestjs/common';
import { CreateAuthDto } from './dto/create-auth.dto';
import { User, UserDocument } from '../user/entities/user.entity';
import { InjectModel } from '@nestjs/mongoose';
import { Model, mongo, Types } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { Response } from 'express';
import * as bcrypt from 'bcrypt';
import * as jwt from '@nestjs/jwt';
import config from '../../config';
import sendMailer from 'src/app/helpers/sendMailer';
import { passwordResetEmail } from 'src/app/helpers/email-templates';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly jwtService: jwt.JwtService,
  ) {}

  async register(
    { fullName, email, phoneNumber, password }: CreateAuthDto,
    ref?: unknown,
  ) {
    const user = await this.userModel.findOne({ email });
    if (user) {
      throw new HttpException('User already exists', 400);
    }
    await this.userModel.init();

    let referredBy: Types.ObjectId | undefined;
    if (ref !== undefined) {
      const code = typeof ref === 'string' ? ref.trim().toUpperCase() : '';
      if (!/^RH-[0-9A-F]{12}$/.test(code)) {
        throw new BadRequestException('Invalid referral code');
      }

      const referrer = await this.userModel
        .findOne({ referralCode: code })
        .select('_id')
        .lean();
      if (!referrer) {
        throw new BadRequestException('Invalid referral code');
      }
      referredBy = referrer._id;
    }

    const maxAttempts = 3;
    for (let attempt = 1; ; attempt++) {
      const referralCode = `RH-${randomBytes(6).toString('hex').toUpperCase()}`;

      try {
        const newUser = await this.userModel.create({
          fullName,
          email,
          phoneNumber,
          password,
          referralCode,
          referredBy,
        });
        const result: Partial<User> = newUser.toObject();
        delete result.password;
        return result;
      } catch (error) {
        if (error instanceof mongo.MongoServerError && error.code === 11000) {
          if (error.keyPattern?.email) {
            throw new HttpException('User already exists', 400);
          }
          if (error.keyPattern?.referralCode && attempt < maxAttempts) {
            continue;
          }
        }
        throw error;
      }
    }
  }

  async login(loginDto: { email: string; password: string }, res: Response) {
    const user = await this.userModel
      .findOne({ email: loginDto.email })
      .select('+password');
    if (!user) {
      throw new HttpException('User not found', 404);
    }

    const isPasswordMatch = await bcrypt.compare(
      loginDto.password,
      user.password,
    );
    if (!isPasswordMatch) {
      throw new HttpException('Incorrect password', 401);
    }

    const accessToken = this.jwtService.sign(
      { id: user._id, email: user.email, role: user.role },
      {
        secret: config.jwt.accessTokenSecret,
        expiresIn: config.jwt.accessTokenExpires as any,
      } as jwt.JwtSignOptions,
    );
    const refreshToken = this.jwtService.sign(
      { id: user._id, email: user.email, role: user.role },
      {
        secret: config.jwt.refreshTokenSecret,
        expiresIn: config.jwt.refreshTokenExpires as any,
      } as jwt.JwtSignOptions,
    );
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
    });

    return { accessToken, user };
  }

  async forgotPassword(email: string) {
    const user = await this.userModel.findOne({ email });
    if (!user) throw new HttpException('Email not found', 404);

    const generateOtpNumber = Math.floor(100000 + Math.random() * 900000);

    user.otp = generateOtpNumber.toString();
    user.otpExpiry = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    const emailContent = passwordResetEmail(generateOtpNumber.toString());
    await sendMailer(user.email, 'পাসওয়ার্ড রিসেট OTP', emailContent.html, emailContent.text);

    return { message: 'Check your email for OTP' };
  }

  async verifyEmail(email: string, otp: string) {
    const user = await this.userModel.findOne({ email });
    if (!user) throw new HttpException('Invalid link', 400);

    if (user.otp !== otp) throw new HttpException('Invalid OTP', 400);
    if (!user.otpExpiry) throw new HttpException('Invalid OTP', 400);
    const todayDate = new Date();
    if (user.otpExpiry < todayDate) throw new HttpException('OTP expired', 400);

    user.otp = undefined as any;
    user.otpExpiry = undefined as any;

    user.verifiedForget = true;
    await user.save();
    if (!user.verifiedForget) throw new HttpException('Invalid link', 400);

    return { message: 'OTP verified successfully' };
  }

  async resetPasswordChange(email: string, newPassword: string) {
    const user = await this.userModel.findOne({ email });
    if (!user) throw new HttpException('Invalid link', 400);

    if (!user.verifiedForget) throw new HttpException('Invalid link', 400);

    user.password = newPassword;
    user.verifiedForget = false;
    await user.save();

    return { message: 'Password reset successfully' };
  }

  async changePassword(
    userId: string,
    oldPassword: string,
    newPassword: string,
  ) {
    const user = await this.userModel.findById(userId).select('+password');
    if (!user) throw new HttpException('User not found', 404);
    const isMatch = await bcrypt.compare(oldPassword, user.password);

    if (!isMatch) throw new HttpException('Invalid old password', 400);

    if (oldPassword === newPassword)
      throw new HttpException(
        'New password cannot be same as old password',
        400,
      );

    user.password = newPassword;
    await user.save();

    return { message: 'Password changed successfully' };
  }
}
