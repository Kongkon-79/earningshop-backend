import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminPermissionModule } from '../admin-permission/admin-permission.module';
import { User, UserSchema } from '../user/entities/user.entity';
import { WalletModule } from '../wallet/wallet.module';
import { OtherWorkController } from './other-work.controller';
import {
  OtherWorkSubmission,
  OtherWorkSubmissionSchema,
} from './other-work.entity';
import { OtherWorkService } from './other-work.service';

@Module({
  imports: [
    AdminPermissionModule,
    WalletModule,
    MongooseModule.forFeature([
      { name: OtherWorkSubmission.name, schema: OtherWorkSubmissionSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [OtherWorkController],
  providers: [OtherWorkService],
})
export class OtherWorkModule {}
