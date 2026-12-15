import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminPermissionModule } from '../admin-permission/admin-permission.module';
import { User, UserSchema } from '../user/entities/user.entity';
import { WalletModule } from '../wallet/wallet.module';
import {
  PackagePurchase,
  PackagePurchaseSchema,
} from './entities/package-purchase.entity';
import { Package, PackageSchema } from './entities/package.entity';
import { PackageController } from './package.controller';
import { PackageService } from './package.service';

@Module({
  imports: [
    AdminPermissionModule,
    WalletModule,
    MongooseModule.forFeature([
      { name: Package.name, schema: PackageSchema },
      { name: PackagePurchase.name, schema: PackagePurchaseSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [PackageController],
  providers: [PackageService],
})
export class PackageModule {}
