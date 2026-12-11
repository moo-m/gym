import { callRpc, insertRow, selectRows, updateRows } from "./supabase.js";

export const DEFAULT_PLANS = [
  { name: "شهر واحد", months: 1, price_fils: 10000 },
  { name: "ثلاثة أشهر", months: 3, price_fils: 25000 },
];
export const DEFAULT_PRODUCTS = [
  { name: "زجاجة الماء", price_fils: 250 },
  { name: "كوب البروتين", price_fils: 1000 },
  { name: "كوب الكرياتين", price_fils: 1250 },
];

export async function loadSnapshot() {
  const [customers, subscriptions, products, plans, purchases, payments] = await Promise.all([
    selectRows("customers", { order: "created_at.desc" }),
    selectRows("subscriptions", { order: "start_date.desc" }),
    selectRows("products", { order: "name.asc" }),
    selectRows("subscription_plans", { order: "months.asc" }),
    selectRows("purchases", { order: "purchase_date.desc" }),
    selectRows("payments", { order: "payment_date.desc" }),
  ]);
  return { today: jordanToday(), customers, subscriptions, products, plans, purchases, payments };
}

export function jordanToday() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Amman", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = type => parts.find(value => value.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export function toFils(jd) {
  const amount = Number(jd);
  if (!Number.isFinite(amount) || amount < 0) throw new Error("المبلغ يجب أن يكون رقمًا موجبًا أو صفرًا.");
  const fils = Math.round(amount * 1000);
  if (Math.abs(amount * 1000 - fils) > 1e-7) throw new Error("المبلغ لا يمكن أن يتجاوز ثلاث خانات عشرية.");
  if (!Number.isSafeInteger(fils)) throw new Error("المبلغ أكبر من الحد المسموح.");
  return fils;
}
export function money(fils) {
  return `${(Number(fils || 0) / 1000).toLocaleString("en-JO", { minimumFractionDigits: 0, maximumFractionDigits: 3 })} JD`;
}
export function dateLabel(date) {
  if (!date) return "—";
  const value = typeof date === "string" ? date.slice(0, 10) : new Date(date).toISOString().slice(0, 10);
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("ar-JO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}
export function dateTimeLabel(date) {
  if (!date) return "—";
  return new Intl.DateTimeFormat("ar-JO", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Amman" }).format(new Date(date));
}
export function daysLeft(end, today) {
  return Math.floor((Date.parse(`${String(end).slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}
export function paidFor(data, kind, id) {
  return data.payments.filter(row => kind === "subscription" ? row.subscription_id === id : row.purchase_id === id).reduce((sum, row) => sum + Number(row.amount_fils), 0);
}
export function debtForCustomer(data, customerId) {
  const subscriptions = data.subscriptions.filter(row => row.customer_id === customerId).reduce((sum, row) => sum + Math.max(0, Number(row.price_fils) - paidFor(data, "subscription", row.id)), 0);
  const purchases = data.purchases.filter(row => row.customer_id === customerId).reduce((sum, row) => sum + Math.max(0, Number(row.total_price_fils) - paidFor(data, "purchase", row.id)), 0);
  return subscriptions + purchases;
}

export const api = {
  saveCustomer: (values, id) => id ? updateRows("customers", { id: `eq.${id}` }, values) : insertRow("customers", values),
  removeCustomer: id => callRpc("gym_remove_customer", { p_customer_id: id }),
  saveProduct: (values, id) => id ? updateRows("products", { id: `eq.${id}` }, values) : insertRow("products", values),
  toggleProduct: (id, is_active) => updateRows("products", { id: `eq.${id}` }, { is_active }),
  savePlan: (id, values) => updateRows("subscription_plans", { id: `eq.${id}` }, values),
  renewSubscription: async (customerId, planId, paidJd) => {
    const result = await callRpc("gym_renew_subscription", { p_customer_id: customerId, p_plan_id: planId, p_paid_fils: toFils(paidJd) });
    return Array.isArray(result) ? result[0] : result;
  },
  createPurchase: async (customerId, productId, quantity, paidJd) => {
    const result = await callRpc("gym_create_purchase", { p_customer_id: customerId, p_product_id: productId, p_quantity: quantity, p_paid_fils: toFils(paidJd) });
    return Array.isArray(result) ? result[0] : result;
  },
  recordPayment: (kind, id, amountJd) => callRpc("gym_record_payment", { p_kind: kind, p_id: id, p_amount_fils: toFils(amountJd) }),
};
