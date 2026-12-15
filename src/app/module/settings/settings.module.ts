import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminPermissionModule } from '../admin-permission/admin-permission.module';
import { SettingsController } from './settings.controller';
import { AppSetting, AppSettingSchema } from './settings.entity';
import { SettingsService } from './settings.service';

@Global()
@Module({
  imports: [
    AdminPermissionModule,
    MongooseModule.forFeature([
      { name: AppSetting.name, schema: AppSettingSchema },
    ]),
  ],
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
