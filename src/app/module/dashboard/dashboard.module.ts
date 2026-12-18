import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminPermissionModule } from '../admin-permission/admin-permission.module';
import { Order, OrderSchema } from '../order/entities/order.entity';
import {
  OtherWorkSubmission,
  OtherWorkSubmissionSchema,
} from '../other-work/other-work.entity';
import {
  PackagePurchase,
  PackagePurchaseSchema,
} from '../package/entities/package-purchase.entity';
import {
  ResellSubmission,
  ResellSubmissionSchema,
} from '../reselling/reselling.entity';
import {
  TaskSubmission,
  TaskSubmissionSchema,
} from '../task/entities/task-submission.entity';
import { User, UserSchema } from '../user/entities/user.entity';
import { WalletModule } from '../wallet/wallet.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [
    AdminPermissionModule,
    WalletModule,
    MongooseModule.forFeature([
      { name: Order.name, schema: OrderSchema },
      { name: PackagePurchase.name, schema: PackagePurchaseSchema },
      { name: TaskSubmission.name, schema: TaskSubmissionSchema },
      { name: OtherWorkSubmission.name, schema: OtherWorkSubmissionSchema },
      { name: ResellSubmission.name, schema: ResellSubmissionSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
