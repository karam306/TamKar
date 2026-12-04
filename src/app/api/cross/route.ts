import { storeBoost } from "@/lib/boost";
import { crossSell } from "@/lib/cross-sell";
import { getStore } from "@/lib/data";

/** Cart page suggestions: ?s=<store>&ids=<product ids in the cart, comma separated>. */
export async function GET(req: Request) {
  try {
    const u = new URL(req.url);
    const store = await getStore(String(u.searchParams.get("s") ?? "").slice(0, 60));
    if (!store || !storeBoost(store).upsell) return Response.json({ items: [] });
    const ids = String(u.searchParams.get("ids") ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter((x) => /^[\w-]{2,40}$/.test(x))
      .slice(0, 30);
    const items = await crossSell(store.id, ids, 4);
    return Response.json({ items }, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch {
    return Response.json({ items: [] });
  }
}
