import { QRIS_PLAN_PRICES_IDR, QRIS_PERIOD_DISCOUNTS, qrisBaseAmountIdr } from '../../api/src/qris-payments.js';
import { PLAN_ACCOUNT_LIMITS } from '../../api/src/accounts.js';

// Read-only presentation model. The static Pages snapshot is compared by lint:ui.
const storageGB = { starter:5, basic:10, pro:25, agency:100 };
export const plans = Object.freeze(Object.entries(QRIS_PLAN_PRICES_IDR).map(([id,amount]) =>
  Object.freeze({
    id, amount, name:id[0].toUpperCase()+id.slice(1),
    accounts:PLAN_ACCOUNT_LIMITS[id], storage:storageGB[id],
    totals:Object.freeze(Object.fromEntries(Object.keys(QRIS_PERIOD_DISCOUNTS).map(months =>
      [months,qrisBaseAmountIdr(id,Number(months))])))
  })
));
