"use server";

import { refresh, revalidatePath } from "next/cache";
import type { FormState } from "@/components/form-ui";
import { requireOwner } from "@/lib/auth";
import { FX_ROUND_STEPS, type Fx } from "@/lib/fx";

/**
 * Today's exchange rate, one value for every product. Dollar stores: customers see pounds.
 * Pound stores: only powers the "$" switch. An empty rate turns it off.
 */
export async function saveFx(_: FormState, form: FormData): Promise<FormState> {
  const { store, db } = await requireOwner();
  const raw = String(form.get("rate") ?? "").replace(/[,\s٬]/g, "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const old = store.shipping?.fx;
  let fx: Fx | null = null;
  if (raw) {
    const rate = Number(raw);
    if (!(rate > 0) || rate > 1_000_000) return { error: "اكتب سعر الصرف رقماً، مثل 115." };
    const roundIn = Number(form.get("round") ?? old?.round ?? 5);
    const show = (form.get("show") ?? old?.show) === "both" ? "both" : "syp";
    // The full form sends the switch checkbox; the quick form on the home page keeps it as it was.
    const toggle = form.has("toggle_set") ? form.get("toggle") === "on" : old?.toggle !== false;
    fx = {
      rate: Math.round(rate * 100) / 100,
      round: FX_ROUND_STEPS.includes(roundIn) ? roundIn : 1,
      show,
      toggle,
      updated_at: new Date().toISOString(),
    };
  }
  const { error } = await db
    .from("stores")
    .update({ shipping: { ...(store.shipping ?? {}), fx } })
    .eq("id", store.id);
  if (error) return { error: "لم يُحفظ سعر الصرف. تحقق من الاتصال ثم أعد المحاولة." };
  revalidatePath("/dashboard", "layout");
  revalidatePath(`/s/${store.slug}`, "layout");
  refresh();
  if (!fx)
    return { ok: store.currency === "USD" ? "أُوقف التحويل. تظهر الأسعار بالدولار." : "حُذف سعر الصرف، وأُخفي زر الدولار من المتجر." };
  return { ok: `حُفظ سعر الصرف: ${fx.rate} ل.س للدولار. تغيّرت أسعار كل المنتجات في المتجر.` };
}
