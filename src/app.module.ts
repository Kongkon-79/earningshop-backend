import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import config from './app/config';
import { ContactModule } from './app/module/contact/contact.module';
import { AuthModule } from './app/module/auth/auth.module';
import { UserModule } from './app/module/user/user.module';
import { AdminPermissionModule } from './app/module/admin-permission/admin-permission.module';
import { TaskModule } from './app/module/task/task.module';
import { VideoModule } from './app/module/video/video.module';
import { ProductModule } from './app/module/product/product.module';
import { OrderModule } from './app/module/order/order.module';
import { BannerModule } from './app/module/banner/banner.module';
import { GenerationModule } from './app/module/generation/generation.module';
import { PackageModule } from './app/module/package/package.module';
import { WalletModule } from './app/module/wallet/wallet.module';
import { DashboardModule } from './app/module/dashboard/dashboard.module';
import { SettingsModule } from './app/module/settings/settings.module';
import { OtherWorkModule } from './app/module/other-work/other-work.module';
import { ResellingModule } from './app/module/reselling/reselling.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRoot(config.mongoUri),
    SettingsModule,
    UserModule,
    AuthModule,
    ContactModule,
    AdminPermissionModule,
    TaskModule,
    VideoModule,
    ProductModule,
    OrderModule,
    BannerModule,
    GenerationModule,
    PackageModule,
    WalletModule,
    DashboardModule,
    ResellingModule,
    OtherWorkModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
