import "server-only";
import { demoProducts } from "./demo-data";
import { getProductsByIds, isDemoStore } from "./data";
import { isSoldOut } from "./product-utils";
import { hasSupabase, supabaseAdmin, supabasePublic } from "./supabase";
import type { OrderLine, Product } from "./types";

// Must match the columns granted to "anon" (see PRODUCT_COLUMNS in data.ts).
const COLUMNS =
  "id, store_id, title, description, price, compare_at_price, images, category, stock, active, sku, options, variants, collection_ids, specs";

/** The groups a product belongs to: its collections, else its category. */
function groups(p: Product): string[] {
  const g = (p.collection_ids ?? []).map((c) => `col:${c}`);
  if (!g.length && p.category) g.push(`cat:${p.category}`);
  return g;
}

/**
 * Automatic cross-selling: products from OTHER collections that go with what the
 * customer is looking at (product page) or already has in the cart.
 *
 * Order of preference, all from the store's own data:
 *  1. bought together with these products in past orders,
 *  2. the store's best sellers (recent orders),
 *  3. newest products,
 * taking one product per collection in turn, so the suggestions are varied.
 * When the store has too few other collections, the rest comes from anywhere.
 */
export async function crossSell(storeId: string, sourceIds: string[], limit = 4): Promise<Product[]> {
  const source = new Set(sourceIds);
  const demo = isDemoStore(storeId) || !hasSupabase;

  const pool: Product[] = demo
    ? demoProducts.filter((p) => p.store_id === storeId && p.active)
    : (((
        await supabasePublic()
          .from("products")
          .select(COLUMNS)
          .eq("store_id", storeId)
          .eq("active", true)
          .order("created_at", { ascending: false })
          .limit(300)
      ).data as Product[]) ?? []).map((p) => ({
        ...p,
        price: Number(p.price),
        compare_at_price: p.compare_at_price == null ? null : Number(p.compare_at_price),
      }));

  // Sales and "bought together" counts from the last orders.
  const together = new Map<string, number>();
  const sales = new Map<string, number>();
  if (!demo) {
    const { data } = await supabaseAdmin()
      .from("orders")
      .select("items")
      .eq("store_id", storeId)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(400);
    for (const o of data ?? []) {
      const ids = [...new Set(((o.items as OrderLine[]) ?? []).map((i) => i.productId).filter(Boolean))];
      const hit = ids.some((id) => source.has(id));
      for (const id of ids) {
        sales.set(id, (sales.get(id) ?? 0) + 1);
        if (hit && !source.has(id)) together.set(id, (together.get(id) ?? 0) + 1);
      }
    }
  }

  // Bought-together products older than the pool still count.
  const known = new Set(pool.map((p) => p.id));
  const missing = [...together.keys()].filter((id) => !known.has(id)).slice(0, 20);
  if (missing.length) pool.push(...(await getProductsByIds(storeId, missing)));

  const sourceProducts = pool.filter((p) => source.has(p.id));
  const sourceGroups = new Set(sourceProducts.flatMap(groups));
  const age = new Map(pool.map((p, i) => [p.id, i]));
  const score = (p: Product) =>
    (together.get(p.id) ?? 0) * 1000 + (sales.get(p.id) ?? 0) * 10 - (age.get(p.id) ?? 0) / 1000;

  const candidates = pool
    .filter((p) => !source.has(p.id) && !isSoldOut(p))
    .sort((a, b) => score(b) - score(a));
  const other = candidates.filter((p) => !groups(p).some((g) => sourceGroups.has(g)));

  // One per collection in turn, best collections first.
  const buckets = new Map<string, Product[]>();
  for (const p of other) {
    const key = groups(p)[0] ?? `one:${p.id}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(p);
  }
  const picked: Product[] = [];
  const lists = [...buckets.values()];
  for (let round = 0; picked.length < limit && lists.some((l) => l.length > round); round++) {
    for (const l of lists) {
      if (picked.length >= limit) break;
      if (l[round]) picked.push(l[round]);
    }
  }
  for (const p of candidates) {
    if (picked.length >= limit) break;
    if (!picked.includes(p)) picked.push(p);
  }
  return picked;
}
