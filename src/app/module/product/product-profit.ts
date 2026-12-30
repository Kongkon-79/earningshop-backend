/**
 * Per-piece profit breakdown for the admin dashboard (client formula):
 *
 *   লাভ (profit)         = বিক্রয় মূল্য − ক্রয় মূল্য
 *   নিট লাভ (net profit) = লাভ − শপিং টোকেন − রিসেলিং কমিশন
 *
 * e.g. sale 580, cost 520 → profit 60; 60 − 5 token − 15 reselling = 40.
 *
 * The shopping token uses the same rule as order delivery
 * (OrderService.deliverOrder): the product's fixed rewardTokens when it is
 * above 0, otherwise purchaseRewardRate % of the sale price. 1 token = ৳1.
 *
 * The reselling commission works the same way: the product's fixed ৳
 * resellCommission when it is above 0, otherwise resellCommissionRate % of
 * the profit (sale − purchase; 0 when there is no profit).
 */
export type ProductProfit = {
  purchasePrice: number | null;
  salePrice: number | null;
  profit: number | null;
  tokenValue: number;
  tokenFromRate: boolean;
  resellCommission: number;
  resellFromRate: boolean;
  netProfit: number | null;
};

type ProfitInput = {
  purchasePrice?: number | null;
  discountPrice?: number | null;
  orginalPrice?: number | null;
  rewardTokens?: number | null;
  resellCommission?: number | null;
};

const round2 = (value: number) => Math.round(value * 100) / 100;
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

export function productSalePrice(product: ProfitInput): number | null {
  return finite(product.discountPrice)
    ? product.discountPrice
    : finite(product.orginalPrice)
      ? product.orginalPrice
      : null;
}

/** ৳ reselling commission per piece: fixed amount, else rate % of profit. */
export function effectiveResellCommission(
  product: ProfitInput,
  resellCommissionRate: number,
): number {
  if (finite(product.resellCommission) && product.resellCommission > 0) {
    return round2(product.resellCommission);
  }
  const salePrice = productSalePrice(product);
  if (salePrice === null || !finite(product.purchasePrice)) return 0;
  const profit = salePrice - product.purchasePrice;
  if (profit <= 0 || !finite(resellCommissionRate)) return 0;
  return round2((profit * resellCommissionRate) / 100);
}

export function productProfit(
  product: ProfitInput,
  purchaseRewardRate: number,
  resellCommissionRate: number,
): ProductProfit {
  const salePrice = finite(product.discountPrice)
    ? product.discountPrice
    : finite(product.orginalPrice)
      ? product.orginalPrice
      : null;
  const purchasePrice = finite(product.purchasePrice)
    ? product.purchasePrice
    : null;

  const fixedToken =
    finite(product.rewardTokens) && product.rewardTokens > 0
      ? round2(product.rewardTokens)
      : 0;
  const tokenFromRate = fixedToken === 0;
  const tokenValue = tokenFromRate
    ? salePrice === null
      ? 0
      : round2((salePrice * purchaseRewardRate) / 100)
    : fixedToken;

  const resellFromRate = !(
    finite(product.resellCommission) && product.resellCommission > 0
  );
  const resellCommission = effectiveResellCommission(
    product,
    resellCommissionRate,
  );

  const profit =
    salePrice === null || purchasePrice === null
      ? null
      : round2(salePrice - purchasePrice);
  const netProfit =
    profit === null ? null : round2(profit - tokenValue - resellCommission);

  return {
    purchasePrice,
    salePrice,
    profit,
    tokenValue,
    tokenFromRate,
    resellCommission,
    resellFromRate,
    netProfit,
  };
}
