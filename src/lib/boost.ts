/**
 * Storefront extras that help a visitor decide, chosen by the merchant in
 * Settings > أدوات زيادة المبيعات. Kept in stores.shipping.boost (readable on the store).
 *
 * proof:  small notes in the corner built from the store's real recent orders and
 *         real visitors on a product page. Nothing is invented.
 * names:  show the customer's first name in those notes (else "زبون").
 * upsell: "أكمل طلبك" suggestions from other collections on product and cart pages.
 */
export type Boost = { proof: boolean; names: boolean; upsell: boolean };

export function storeBoost(store: { shipping?: { boost?: Partial<Boost> | null } | null }): Boost {
  const b = store.shipping?.boost ?? {};
  return {
    proof: b.proof !== false,
    names: b.names !== false,
    upsell: b.upsell !== false,
  };
}
