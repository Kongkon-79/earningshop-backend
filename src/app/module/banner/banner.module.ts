import { Module } from '@nestjs/common';
import { AdminPermissionModule } from '../admin-permission/admin-permission.module';
import { BannerService } from './banner.service';
import { BannerController } from './banner.controller';
import { MongooseModule } from '@nestjs/mongoose';
import { Banner, BannerSchema } from './entities/banner.entity';
import { User, UserSchema } from '../user/entities/user.entity';

@Module({
  imports: [
    AdminPermissionModule,
    MongooseModule.forFeature([
      { name: Banner.name, schema: BannerSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [BannerController],
  providers: [BannerService],
})
export class BannerModule {}
