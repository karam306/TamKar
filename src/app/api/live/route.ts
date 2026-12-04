import { storeBoost } from "@/lib/boost";
import { demoProducts } from "@/lib/demo-data";
import { getProduct, getStore, isDemoStore } from "@/lib/data";
import { hasSupabase, supabaseAdmin } from "@/lib/supabase";
import type { OrderLine } from "@/lib/types";

export type LiveNote = {
  name: string | null;
  city: string | null;
  title: string;
  image: string | null;
  productId: string;
  /** Minutes since the order. */
  ago: number;
};

const EMPTY = { recent: [] as LiveNote[], viewers: 0 };
const json = (body: unknown) =>
  Response.json(body, { headers: { "Cache-Control": "no-store" } });

/** First name only, never the full name or the phone. */
const firstName = (full: string) => full.trim().split(/\s+/)[0]?.slice(0, 15) || null;

/**
 * Live notes for the storefront corner.
 * ?s=<store>&r=1         recent real orders (last 7 days), first name + city + product
 * ?s=<store>&p=<id>&v=<visitor>  records this visitor and returns other visitors on the product now
 * Sample (demo) stores get sample notes so the feature can be shown to merchants.
 */
export async function GET(req: Request) {
  try {
    const u = new URL(req.url);
    const store = await getStore(String(u.searchParams.get("s") ?? "").slice(0, 60));
    if (!store) return json(EMPTY);
    const boost = storeBoost(store);
    if (!boost.proof) return json(EMPTY);
    const out = { recent: [] as LiveNote[], viewers: 0 };

    if (u.searchParams.get("r") === "1") {
      out.recent = isDemoStore(store.id) ? demoNotes(store.id, store.city) : await recentOrders(store.id);
      if (!boost.names) out.recent = out.recent.map((n) => ({ ...n, name: null }));
    }

    const pid = u.searchParams.get("p");
    const visitor = String(u.searchParams.get("v") ?? "").replace(/[^\w-]/g, "").slice(0, 40);
    if (pid && visitor.length >= 8) {
      if (isDemoStore(store.id)) {
        out.viewers = 2 + (pid.charCodeAt(pid.length - 1) % 4);
      } else if (hasSupabase) {
        const product = await getProduct(store.id, pid);
        if (product) {
          const { data, error } = await supabaseAdmin().rpc("live_ping", {
            p_store: store.id,
            p_product: product.id,
            p_visitor: visitor,
          });
          if (!error) out.viewers = Number(data) || 0;
        }
      }
    }
    return json(out);
  } catch {
    return json(EMPTY);
  }
}

async function recentOrders(storeId: string): Promise<LiveNote[]> {
  if (!hasSupabase) return [];
  const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const { data } = await supabaseAdmin()
    .from("orders")
    .select("customer_name, city, items, created_at, status")
    .eq("store_id", storeId)
    .neq("status", "cancelled")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(12);
  const now = Date.now();
  return (data ?? []).flatMap((o) => {
    const line = ((o.items as OrderLine[]) ?? [])[0];
    if (!line?.title || !line.productId) return [];
    return [
      {
        name: firstName(String(o.customer_name ?? "")),
        city: (o.city as string)?.trim() || null,
        title: line.title,
        image: line.image ?? null,
        productId: line.productId,
        ago: Math.max(0, Math.round((now - new Date(o.created_at as string).getTime()) / 60000)),
      },
    ];
  });
}

// Sample stores only: sample orders, so merchants can see how the notes look.
const DEMO_NAMES = ["أحمد", "لمى", "محمد", "ريم", "خالد", "سارة", "عمر", "نور"];
const DEMO_CITIES = ["دمشق", "حمص", "حلب", "حماة", "اللاذقية"];
function demoNotes(storeId: string, city?: string | null): LiveNote[] {
  const list = demoProducts.filter((p) => p.store_id === storeId && p.active).slice(0, 8);
  return list.map((p, i) => ({
    name: DEMO_NAMES[i % DEMO_NAMES.length],
    city: i % 3 === 0 && city ? city : DEMO_CITIES[(i * 2) % DEMO_CITIES.length],
    title: p.title,
    image: p.images[0] ?? null,
    productId: p.id,
    ago: [4, 11, 26, 48, 95, 180, 360, 900][i] ?? 60,
  }));
}
