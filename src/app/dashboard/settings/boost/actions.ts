"use server";

import { refresh, revalidatePath } from "next/cache";
import type { FormState } from "@/components/form-ui";
import { requireOwner } from "@/lib/auth";

export async function saveBoost(_: FormState, form: FormData): Promise<FormState> {
  const { store, db } = await requireOwner();
  const boost = {
    proof: form.get("proof") === "on",
    names: form.get("names") === "on",
    upsell: form.get("upsell") === "on",
  };
  const { error } = await db
    .from("stores")
    .update({ shipping: { ...(store.shipping ?? {}), boost } })
    .eq("id", store.id);
  if (error) return { error: "لم تُحفظ الإعدادات. تحقق من الاتصال ثم أعد المحاولة." };
  revalidatePath("/dashboard", "layout");
  revalidatePath(`/s/${store.slug}`, "layout");
  refresh();
  return { ok: "حُفظت الإعدادات، وظهرت في متجرك." };
}
