"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/components/store-context";
import { ProductCard } from "@/components/store-ui";
import type { Product } from "@/lib/types";

/** "قد تحتاج أيضاً" under the cart: products from other collections (lib/cross-sell.ts). */
export function CartSuggestions({ ids }: { ids: string[] }) {
  const { slug, boost } = useStore();
  const [items, setItems] = useState<Product[]>([]);
  const key = [...new Set(ids)].sort().join(",");

  useEffect(() => {
    if (!boost?.upsell || !key) return;
    const ctrl = new AbortController();
    fetch(`/api/cross?s=${encodeURIComponent(slug)}&ids=${encodeURIComponent(key)}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((j: { items?: Product[] }) => setItems(j.items ?? []))
      .catch(() => {});
    return () => ctrl.abort();
  }, [boost?.upsell, slug, key]);

  const shown = items.filter((p) => !ids.includes(p.id));
  if (!boost?.upsell || shown.length === 0) return null;
  return (
    <div className="mt-10">
      <h2 className="text-xl">قد تحتاج أيضاً</h2>
      <p className="mb-4 mt-1 text-sm text-muted">مختارات من أقسام أخرى في المتجر</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {shown.slice(0, 4).map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </div>
  );
}
