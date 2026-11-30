import "server-only";
import webpush from "web-push";
import { supabaseAdmin } from "@/lib/supabase";

/**
 * Order notifications on the merchant's devices (Web Push, update 019).
 * The signing keys (VAPID) are created by the server the first time they are needed and kept
 * in platform_secrets, so nothing has to be added in Vercel. VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY
 * env vars, if set, take priority.
 */
type Keys = { publicKey: string; privateKey: string };
let cached: Keys | null = null;

/** null when update 019 has not been run yet. */
export async function vapidKeys(): Promise<Keys | null> {
  if (cached) return cached;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    cached = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
    return cached;
  }
  const db = supabaseAdmin();
  const read = await db.from("platform_secrets").select("value").eq("key", "vapid").maybeSingle();
  if (read.error) return null;
  if (read.data?.value?.publicKey) return (cached = read.data.value as Keys);
  // First use: make the keys. If two requests race, the first saved pair wins.
  await db.from("platform_secrets").upsert({ key: "vapid", value: webpush.generateVAPIDKeys() }, { onConflict: "key", ignoreDuplicates: true });
  const again = await db.from("platform_secrets").select("value").eq("key", "vapid").maybeSingle();
  return again.data?.value?.publicKey ? (cached = again.data.value as Keys) : null;
}

export type PushMessage = { title: string; body: string; url: string; tag?: string };

/**
 * Sends to every device of the store whose person may see orders (the owner, and staff with the
 * "orders" tab). Never throws. Devices that were uninstalled or blocked are removed.
 */
export async function pushToStore(storeId: string, msg: PushMessage, onlyUserId?: string): Promise<number> {
  try {
    const keys = await vapidKeys();
    if (!keys) return 0;
    const db = supabaseAdmin();
    let q = db.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").eq("store_id", storeId);
    if (onlyUserId) q = q.eq("user_id", onlyUserId);
    const { data: subs } = await q;
    if (!subs?.length) return 0;

    const [{ data: store }, { data: staff }] = await Promise.all([
      db.from("stores").select("owner_id").eq("id", storeId).maybeSingle(),
      db.from("store_staff").select("user_id, permissions").eq("store_id", storeId),
    ]);
    const allowed = new Set<string>([store?.owner_id].filter(Boolean) as string[]);
    for (const s of staff ?? []) if ((s.permissions as string[] | null)?.includes("orders")) allowed.add(s.user_id);

    const payload = JSON.stringify(msg);
    let sent = 0;
    await Promise.all(
      subs
        .filter((s) => allowed.has(s.user_id))
        .map(async (s) => {
          try {
            await webpush.sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              payload,
              { vapidDetails: { subject: "https://www.kunstores.com", ...keys }, TTL: 60 * 60 * 24, urgency: "high" },
            );
            sent++;
            await db.from("push_subscriptions").update({ last_sent_at: new Date().toISOString() }).eq("id", s.id);
          } catch (e) {
            const code = (e as { statusCode?: number }).statusCode;
            if (code === 404 || code === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
            else console.error("push", code, (e as Error).message);
          }
        }),
    );
    return sent;
  } catch (e) {
    console.error("pushToStore", e);
    return 0;
  }
}

/** Short new-order alert for the merchant's devices (the full details stay in the order page). */
export async function pushNewOrder(
  store: { id: string; name: string; currency: string },
  o: { id: string; number: number; total: number; customer_name: string; items: { qty: number }[]; fulfillment: "pickup" | "delivery" },
  dashboardOrigin: string,
) {
  const count = o.items.reduce((n, i) => n + (Number(i.qty) || 0), 0);
  const { formatPrice } = await import("./format");
  await pushToStore(store.id, {
    title: `طلب جديد #${o.number}`,
    body: `${o.customer_name}، ${count} ${count === 1 ? "قطعة" : count === 2 ? "قطعتان" : count <= 10 ? "قطع" : "قطعة"}، ${formatPrice(o.total, store.currency as never)}. ${o.fulfillment === "pickup" ? "استلام من المحل" : "توصيل"}.`,
    url: `${dashboardOrigin}/dashboard/orders/${o.id}`,
    tag: `order-${o.id}`,
  });
}
