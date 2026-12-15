import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from '../user/entities/user.entity';
import { Video, VideoSchema } from './entities/video.entity';
import { VideoService } from './video.service';
import { VideoController } from './video.controller';
import { AdminPermissionModule } from '../admin-permission/admin-permission.module';

@Module({
  imports: [
    AdminPermissionModule,
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Video.name, schema: VideoSchema },
    ]),
  ],
  controllers: [VideoController],
  providers: [VideoService],
})
export class VideoModule {}
