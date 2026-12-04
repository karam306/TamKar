import type { Currency } from "./types";

/**
 * Exchange-rate pricing. A store that prices in US dollars can set today's rate,
 * and customers then see (and pay) Syrian pounds. Prices stay in dollars in the
 * database; only what is shown changes. Each order keeps the rate it was placed at.
 */
export type Fx = {
  /** Syrian pounds for one US dollar (new pound). */
  rate: number;
  /** Round customer prices up to this step: 1, 5, 10, 50, 100... */
  round: number;
  /** "syp": pounds only. "both": pounds, with the dollar price beside it. */
  show: "syp" | "both";
  /** Customers get a "ل.س / $" switch at the top of the store. On unless turned off. */
  toggle?: boolean;
  updated_at?: string | null;
};

export const FX_ROUND_STEPS = [1, 5, 10, 50, 100, 500];

/** The rate in force for a store, or null when prices show as they are. */
export function liveFx(store: {
  currency: Currency;
  shipping?: { fx?: Fx | null } | null;
}): Fx | null {
  const fx = store.shipping?.fx;
  if (store.currency !== "USD" || !fx || !(Number(fx.rate) > 0)) return null;
  return {
    rate: Number(fx.rate),
    round: Number(fx.round) > 0 ? Number(fx.round) : 1,
    show: fx.show === "both" ? "both" : "syp",
    toggle: fx.toggle !== false,
    updated_at: fx.updated_at ?? null,
  };
}

/** One dollar amount in pounds, rounded up to the store's step (the store never loses). */
export function toSyp(usd: number, fx: Fx): number {
  const step = fx.round > 0 ? fx.round : 1;
  return Math.ceil((usd * fx.rate) / step - 1e-9) * step;
}

const num = (n: number, max: number) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: max }).format(n);

function plain(amount: number, currency: Currency): string {
  return currency === "SYP" ? `${num(amount, 0)} ل.س` : `$${num(amount, 2)}`;
}

/**
 * Everything needed to show money for a store (or an order, with the rate it kept).
 * `price` for one unit price, `totals` for a set of lines so that the total is
 * always the sum of the lines the customer sees.
 */
export function money(currency: Currency, fx: Fx | null) {
  const cur: Currency = fx ? "SYP" : currency;
  const unit = (usd: number) => (fx ? toSyp(usd, fx) : usd);
  /** Already converted amount, with the dollar hint when the store shows both. */
  const text = (amount: number, usd?: number) =>
    fx?.show === "both" && usd != null
      ? `${plain(amount, cur)} ($${num(usd, 2)})`
      : plain(amount, cur);
  const price = (usd: number) => text(unit(usd), usd);
  const totals = (
    items: { price: number; qty: number }[],
    discount = 0,
    shipping = 0,
  ) => {
    const subtotal = items.reduce((s, i) => s + unit(i.price) * i.qty, 0);
    const d = discount > 0 ? unit(discount) : 0;
    const sh = shipping > 0 ? unit(shipping) : 0;
    return { subtotal, discount: d, shipping: sh, total: Math.max(0, subtotal - d + sh) };
  };
  return { cur, fx, unit, text, price, totals };
}

export type Money = ReturnType<typeof money>;

/**
 * The rate behind the customer's currency switch, or null when there is no switch.
 * Dollar stores use it to show pounds (see liveFx); pound stores only use it to let
 * customers see an approximate dollar price. Orders always keep the store's own
 * pricing, so the switch only changes what is shown.
 */
export function switchRate(store: {
  currency: Currency;
  shipping?: { fx?: Fx | null } | null;
}): number | null {
  const fx = store.shipping?.fx;
  if (!fx || !(Number(fx.rate) > 0) || fx.toggle === false) return null;
  return Number(fx.rate);
}

/** The currency the store shows before the customer touches the switch. */
export function homeCurrency(currency: Currency, fx: Fx | null): Currency {
  return fx ? "SYP" : currency;
}

/** Pound amounts shown in dollars (pound stores, when the customer picks $). */
function dollarsFromPounds(rate: number): Money {
  const unit = (syp: number) => Math.round((syp / rate) * 100) / 100;
  const text = (amount: number) => plain(amount, "USD");
  return {
    cur: "USD",
    fx: null,
    unit,
    text,
    price: (syp: number) => text(unit(syp)),
    totals: (items, discount = 0, shipping = 0) => {
      const subtotal = items.reduce((s, i) => s + unit(i.price) * i.qty, 0);
      const d = discount > 0 ? unit(discount) : 0;
      const sh = shipping > 0 ? unit(shipping) : 0;
      return { subtotal, discount: d, shipping: sh, total: Math.max(0, subtotal - d + sh) };
    },
  };
}

/** Money as the customer chose to see it with the currency switch. */
export function viewMoney(currency: Currency, fx: Fx | null, rate: number | null, view: Currency): Money {
  if (currency === "USD") return money("USD", view === "USD" ? null : fx);
  if (view === "USD" && rate) return dollarsFromPounds(rate);
  return money("SYP", null);
}
