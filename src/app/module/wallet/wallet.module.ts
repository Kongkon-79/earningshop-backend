import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminPermissionModule } from '../admin-permission/admin-permission.module';
import {
  WalletTransaction,
  WalletTransactionSchema,
} from '../task/entities/wallet-transaction.entity';
import { User, UserSchema } from '../user/entities/user.entity';
import { IncomeEntry, IncomeEntrySchema } from './income-entry.entity';
import { WalletController } from './wallet.controller';
import {
  GenerationCommission,
  GenerationCommissionSchema,
  WalletAdjustment,
  WalletAdjustmentSchema,
  Withdrawal,
  WithdrawalSchema,
} from './wallet.entity';
import { WalletService } from './wallet.service';

@Module({
  imports: [
    AdminPermissionModule,
    MongooseModule.forFeature([
      { name: WalletTransaction.name, schema: WalletTransactionSchema },
      { name: GenerationCommission.name, schema: GenerationCommissionSchema },
      { name: Withdrawal.name, schema: WithdrawalSchema },
      { name: WalletAdjustment.name, schema: WalletAdjustmentSchema },
      { name: IncomeEntry.name, schema: IncomeEntrySchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [WalletController],
  providers: [WalletService],
  exports: [WalletService, MongooseModule],
})
export class WalletModule {}
