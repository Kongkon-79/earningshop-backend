import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types, mongo } from 'mongoose';
import buildWhereConditions from '../../helpers/buildWhereConditions';
import paginationHelper, { IOptions } from '../../helpers/pagenation';
import sendMailer from '../../helpers/sendMailer';
import { orderConfirmedEmail } from '../../helpers/email-templates';
import { requirePermanentMember } from '../../helpers/membership';
import { Product } from '../product/entities/product.entity';
import { SettingsService } from '../settings/settings.service';
import { User } from '../user/entities/user.entity';
import { IncomeEntry } from '../wallet/income-entry.entity';
import { WalletService } from '../wallet/wallet.service';
import { ApproveOrderDto, CreateOrderDto } from './dto/create-order.dto';
import { Order, type DeliveryZone } from './entities/order.entity';

const round2 = (value: number) => Math.round(value * 100) / 100;

@Injectable()
export class OrderService {
  private readonly logger = new Logger(OrderService.name);

  constructor(
    @InjectModel(Order.name) private readonly orders: Model<Order>,
    @InjectModel(Product.name) private readonly products: Model<Product>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(IncomeEntry.name)
    private readonly incomes: Model<IncomeEntry>,
    @InjectConnection() private readonly connection: Connection,
    private readonly config: ConfigService,
    private readonly settings: SettingsService,
    private readonly wallet: WalletService,
  ) {}

  async createOrder(dto: CreateOrderDto, userId?: string) {
    const {
      items,
      paymentMethod,
      senderPhone,
      transactionId,
      checkoutId,
      deliveryZone,
      walletAmount,
      note,
      ...customer
    } = dto;
    const usesTokens = paymentMethod === 'token';
    if (usesTokens && !userId) {
      throw new ForbiddenException('Log in to pay with tokens');
    }
    if (
      userId &&
      !(await this.users.exists({
        _id: userId,
        role: 'user',
        status: 'active',
      }))
    ) {
      throw new ForbiddenException('Active user account required');
    }

    if ((usesTokens || (walletAmount && walletAmount > 0)) && userId) {
      await requirePermanentMember(this.connection, userId);
    }

    if (usesTokens) {
      if (!checkoutId) throw new BadRequestException('Checkout ID is required');
      const previousOrder = await this.orders.findOne({ userId, checkoutId });
      if (previousOrder) return previousOrder;
    }

    const products = await this.products
      .find({
        _id: { $in: items.map((item) => item.productId) },
        status: 'active',
      })
      .lean<(Product & { _id: Types.ObjectId; price?: number })[]>();
    const productsById = new Map(
      products.map((product) => [product._id.toString(), product]),
    );
    let totalPrice = 0;
    const tokensSpent = 0;
    const rewardTokens = 0;

    const orderItems = items.map(({ productId, quantity }) => {
      const product = productsById.get(productId.toLowerCase());
      if (!product) throw new BadRequestException('Product is not available');
      const unitPrice =
        product.discountPrice ?? product.orginalPrice ?? product.price;
      if (
        unitPrice === undefined ||
        !Number.isFinite(unitPrice) ||
        unitPrice < 0
      ) {
        throw new BadRequestException('Invalid product price');
      }

      totalPrice += unitPrice * quantity;
      // Purchase reward is now a % of price credited on delivery
      // (see deliverOrder) instead of fixed per-product reward tokens.

      const unitRewardTokens =
        product.rewardTokens != null &&
        Number.isFinite(product.rewardTokens) &&
        product.rewardTokens > 0
          ? round2(product.rewardTokens)
          : 0;

      return {
        productId: product._id,
        name: product.name,
        quantity,
        unitPrice,
        unitTokenPrice: undefined,
        unitRewardTokens,
      };
    });
    if (
      !Number.isFinite(totalPrice) ||
      !Number.isSafeInteger(tokensSpent) ||
      !Number.isSafeInteger(rewardTokens) ||
      rewardTokens < 0
    ) {
      throw new BadRequestException('Invalid order total');
    }

    if (!deliveryZone) {
      throw new BadRequestException('Delivery zone is required');
    }
    const deliveryCharge = this.deliveryCharge(deliveryZone);
    const grandTotal = round2(totalPrice + deliveryCharge);
    const order = {
      ...customer,
      ...(note?.trim() ? { note: note.trim() } : {}),
      userId: userId ?? null,
      items: orderItems,
      totalPrice: grandTotal,
      deliveryZone,
      deliveryCharge,
      tokensSpent,
      rewardTokens,
      paymentMethod,
      paymentStatus: 'pending',
    };

    if ((usesTokens || (walletAmount && walletAmount > 0)) && userId) {
      await requirePermanentMember(this.connection, userId);
    }

    if (usesTokens) {
      const { serviceChargeRate: rate } = await this.settings.get();
      if (rate >= 100) {
        throw new BadRequestException('Wallet payment is disabled');
      }
      const requiredToken = round2((grandTotal * 100) / (100 - rate));
      return this.createWalletOrder(
        order,
        requiredToken,
        userId!,
        {},
        checkoutId,
      );
    }

    if (walletAmount && walletAmount > 0) {
      if (!userId) {
        throw new ForbiddenException('Log in to use your token balance');
      }
      return this.createWalletOrder(
        order,
        walletAmount,
        userId,
        paymentMethod === 'cod'
          ? {}
          : {
              senderPhone: senderPhone?.trim(),
              transactionId: transactionId?.trim().toUpperCase(),
            },
      );
    }

    if (paymentMethod === 'cod') return this.orders.create(order);

    if (!senderPhone?.trim() || !transactionId?.trim()) {
      throw new BadRequestException(
        'Sender phone and transaction ID are required',
      );
    }
    await this.orders.init();
    try {
      return await this.orders.create({
        ...order,
        senderPhone: senderPhone.trim(),
        transactionId: transactionId.trim().toUpperCase(),
      });
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw new ConflictException('Transaction ID already used');
      }
      throw error;
    }
  }

  /**
   * Client: token/wallet money can be added to the next order; the service
   * charge (default 7%) is deducted from the amount used.
   */
  private async createWalletOrder(
    order: Record<string, unknown> & { totalPrice: number },
    requested: number,
    userId: string,
    payment: { senderPhone?: string; transactionId?: string },
    checkoutId?: string,
  ) {
    const { serviceChargeRate: rate } = await this.settings.get();
    if (rate >= 100) {
      throw new BadRequestException('Wallet payment is disabled');
    }
    const grand = order.totalPrice;
    let used = round2(requested);
    let credit = round2((used * (100 - rate)) / 100);
    if (credit > grand) {
      // Do not take more than needed to cover the order.
      used = round2((grand * 100) / (100 - rate));
      credit = grand;
    }
    const charge = round2(used - credit);
    const totalPrice = round2(Math.max(0, grand - credit));

    await this.orders.init();
    await this.incomes.init();
    try {
      return await this.connection.transaction(async (session) => {
        if (checkoutId) {
          const previousOrder = await this.orders
            .findOne({ userId, checkoutId })
            .session(session);
          if (previousOrder) return previousOrder;
        }
        // Serialize wallet use for this user.
        const lock = await this.users.updateOne(
          { _id: userId, role: 'user', status: 'active' },
          { $inc: { walletRevision: 1 } },
          { session, timestamps: false },
        );
        if (!lock.matchedCount) {
          throw new ForbiddenException('Active user account required');
        }
        // Client: the shopping token (2% reward) can be used in the next order.
        const { tokenBalance } = await this.wallet.getBalance(userId, session);
        if (tokenBalance < used) {
          throw new ConflictException('Insufficient token balance');
        }

        const [created] = await this.orders.create(
          [
            {
              ...order,
              ...(checkoutId ? { checkoutId } : {}),
              ...(payment.transactionId ? payment : {}),
              totalPrice,
              walletAmountUsed: used,
              walletCredit: credit,
              walletServiceCharge: charge,
              paymentStatus: totalPrice === 0 ? 'verified' : 'pending',
            },
          ],
          { session },
        );
        await this.incomes.create(
          [
            {
              userId: new Types.ObjectId(userId),
              type: 'order_payment',
              amount: used,
              serviceCharge: charge,
              sourceId: created._id,
              note: 'Token used in order',
            },
          ],
          { session },
        );
        return created;
      });
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw new ConflictException('Transaction ID already used');
      }
      throw error;
    }
  }

  /** Receiving numbers set by the super admin (see SettingsService). */
  async paymentMethods() {
    const mobileMethods = await this.settings.paymentNumbers();
    return [...mobileMethods, { method: 'cod' as const, number: null }];
  }

  deliveryCharges() {
    return {
      inside_dhaka: this.deliveryCharge('inside_dhaka'),
      outside_dhaka: this.deliveryCharge('outside_dhaka'),
      currency: 'BDT',
    };
  }

  private deliveryCharge(zone: DeliveryZone) {
    const key =
      zone === 'inside_dhaka'
        ? 'ORDER_DELIVERY_INSIDE_DHAKA'
        : 'ORDER_DELIVERY_OUTSIDE_DHAKA';
    const value = this.config.get<string>(key)?.trim();
    const amount = Number(value);
    if (
      !value ||
      !/^\d+(\.\d{1,2})?$/.test(value) ||
      !Number.isFinite(amount)
    ) {
      throw new ServiceUnavailableException(
        'Delivery charge is not configured',
      );
    }
    return amount;
  }

  async getTokenBalance(userId: string) {
    const user = await this.users.exists({ _id: userId });
    if (!user) throw new NotFoundException('User not found');
    const { tokenBalance } = await this.wallet.getBalance(userId);
    return { tokenBalance };
  }

  async getOrders(options: IOptions, status?: string, userId?: string) {
    const { page, skip, limit, sortBy, sortOrder } = paginationHelper(options);
    if (
      !Number.isSafeInteger(skip) ||
      skip < 0 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      throw new BadRequestException('Invalid pagination');
    }
    const whereConditions = buildWhereConditions(
      status ? { orderStatus: status } : {},
      [],
      userId ? { userId } : {},
    );
    const data = await this.orders
      .find(whereConditions)
      .sort({ [sortBy]: sortOrder, _id: sortOrder })
      .skip(skip)
      .limit(limit);
    const total = await this.orders.countDocuments(whereConditions);
    return { data, meta: { total, page, limit } };
  }

  async getOrder(id: string, userId?: string) {
    const order = await this.orders.findOne(
      userId ? { _id: id, userId } : { _id: id },
    );
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async approveOrder(id: string, adminId: string, dto: ApproveOrderDto) {
    const pendingOrder = await this.getOrder(id);
    const order = await this.orders.findOneAndUpdate(
      { _id: id, orderStatus: 'pending' },
      {
        $set: {
          orderStatus: 'confirmed',
          paymentStatus:
            pendingOrder.paymentMethod === 'cod' ? 'pending' : 'verified',
          approvedBy: adminId,
          expectedDeliveryDate: new Date(dto.expectedDeliveryDate),
        },
      },
      { new: true },
    );
    if (!order) throw new ConflictException('Order is not pending');

    let emailSent = true;
    try {
      const deliveryDate = order.expectedDeliveryDate
        ?.toISOString()
        .slice(0, 10);
      const email = orderConfirmedEmail({
        orderId: order.id,
        expectedDelivery: deliveryDate,
      });
      await sendMailer(
        order.email,
        'আপনার অর্ডার নিশ্চিত হয়েছে',
        email.html,
        email.text,
      );
    } catch {
      emailSent = false;
      this.logger.warn(`Confirmation email failed for order ${order.id}`);
    }
    return { order, emailSent };
  }

  async shipOrder(id: string) {
    const order = await this.orders.findOneAndUpdate(
      {
        _id: id,
        orderStatus: 'confirmed',
        $or: [
          { paymentStatus: 'verified' },
          { paymentMethod: 'cod', paymentStatus: 'pending' },
        ],
      },
      { $set: { orderStatus: 'shipped' } },
      { new: true },
    );
    if (!order) throw new ConflictException('Order is not ready to ship');
    return order;
  }

  deliverOrder(id: string, cashCollected?: boolean) {
    return this.connection.transaction(async (session) => {
      const order = await this.orders.findOneAndUpdate(
        {
          _id: id,
          orderStatus: { $in: ['confirmed', 'shipped'] },
          $or: [
            { paymentStatus: 'verified' },
            ...(cashCollected === true
              ? [{ paymentMethod: 'cod', paymentStatus: 'pending' }]
              : []),
          ],
        },
        { $set: { orderStatus: 'delivered', paymentStatus: 'verified' } },
        { new: true, session },
      );
      if (!order)
        throw new ConflictException(
          'Order cannot be delivered. Confirm cash collection for COD orders.',
        );

      // Client: a permanent member (has an active package) gets 2%
      // (configurable) of the product price as token/money in the wallet.
      if (order.userId && order.paymentMethod !== 'token') {
        const isMember = await this.connection
          .collection('packagepurchases')
          .findOne(
            { userId: order.userId, status: 'active' },
            { session, projection: { _id: 1 } },
          );
        if (isMember) {
          const { purchaseRewardRate } = await this.settings.get(session);
          const reward = round2(
            order.items.reduce((sum, item) => {
              const perUnit = item.unitRewardTokens ?? 0;
              if (perUnit > 0) return sum + perUnit * item.quantity;
              return (
                sum +
                (item.unitPrice * item.quantity * purchaseRewardRate) / 100
              );
            }, 0),
          );
          if (reward > 0) {
            await this.incomes.create(
              [
                {
                  userId: order.userId,
                  type: 'purchase_reward',
                  amount: reward,
                  sourceId: order._id,
                  note: 'Shopping token reward',
                },
              ],
              { session },
            );
            order.purchaseReward = reward;
            await this.orders.updateOne(
              { _id: order._id },
              { $set: { purchaseReward: reward } },
              { session },
            );
          }
        }
      }
      return order;
    });
  }

  cancelOrder(id: string) {
    return this.connection.transaction(async (session) => {
      const order = await this.orders.findOneAndUpdate(
        { _id: id, orderStatus: { $in: ['pending', 'confirmed'] } },
        { $set: { orderStatus: 'cancelled' } },
        { new: true, session },
      );
      if (!order) throw new ConflictException('Order cannot be cancelled');

      if (order.paymentMethod === 'token' && (order.tokensSpent ?? 0) > 0) {
        const result = await this.users.updateOne(
          { _id: order.userId },
          { $inc: { tokenBalance: order.tokensSpent } },
          { session },
        );
        if (!result.matchedCount)
          throw new NotFoundException('Order user not found');
        order.paymentStatus = 'refunded';
        await order.save({ session });
      }

      if (order.userId && (order.walletAmountUsed ?? 0) > 0) {
        await this.incomes.create(
          [
            {
              userId: order.userId,
              type: 'order_refund',
              amount: order.walletAmountUsed,
              sourceId: order._id,
              note: 'Order cancelled: wallet amount returned',
            },
          ],
          { session },
        );
        if (order.paymentMethod === 'token') {
          order.paymentStatus = 'refunded';
          await order.save({ session });
        }
      }
      return order;
    });
  }
}
