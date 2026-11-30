"use server";

import { requireMerchant } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { pushToStore, vapidKeys } from "@/lib/push";
import { platformOrigin } from "@/lib/site-origin";

/** Public key the browser needs to subscribe. null = update 019 not run yet. */
export async function pushPublicKey(): Promise<string | null> {
  await requireMerchant();
  return (await vapidKeys())?.publicKey ?? null;
}

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Turns on order notifications for this device. */
export async function savePushSubscription(sub: Sub, device: string): Promise<{ ok: boolean; error?: string }> {
  const { store, user, perms } = await requireMerchant();
  if (!perms.includes("orders")) return { ok: false, error: "لا تملك صلاحية الطلبات." };
  if (!/^https:\/\//.test(sub?.endpoint ?? "") || !sub.keys?.p256dh || !sub.keys?.auth) return { ok: false, error: "بيانات الجهاز غير صالحة." };
  const { error } = await supabaseAdmin()
    .from("push_subscriptions")
    .upsert(
      { store_id: store.id, user_id: user.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, device: device.slice(0, 120) },
      { onConflict: "endpoint" },
    );
  if (error) return { ok: false, error: "تعذّر الحفظ. حاول مرة أخرى." };
  return { ok: true };
}

/** Turns off notifications for this device. */
export async function removePushSubscription(endpoint: string) {
  const { user } = await requireMerchant();
  await supabaseAdmin().from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", user.id);
}

/** Sends a test alert to the signed-in person's devices. */
export async function sendTestPush(): Promise<number> {
  const { store, user } = await requireMerchant();
  const origin = await platformOrigin();
  return pushToStore(
    store.id,
    { title: "إشعار تجريبي", body: `تعمل إشعارات الطلبات لمتجر ${store.name} على هذا الجهاز.`, url: `${origin}/dashboard/orders`, tag: "test" },
    user.id,
  );
}
