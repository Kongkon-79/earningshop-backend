import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminPermissionModule } from '../admin-permission/admin-permission.module';
import { Product, ProductSchema } from '../product/entities/product.entity';
import { User, UserSchema } from '../user/entities/user.entity';
import { WalletModule } from '../wallet/wallet.module';
import { ResellingController } from './reselling.controller';
import { ResellSubmission, ResellSubmissionSchema } from './reselling.entity';
import { ResellingService } from './reselling.service';

@Module({
  imports: [
    AdminPermissionModule,
    WalletModule,
    MongooseModule.forFeature([
      { name: ResellSubmission.name, schema: ResellSubmissionSchema },
      { name: Product.name, schema: ProductSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [ResellingController],
  providers: [ResellingService],
})
export class ResellingModule {}
