"use client";

import { useActionState, useState } from "react";
import { FormMessage, SubmitButton } from "@/components/form-ui";
import type { Boost } from "@/lib/boost";
import { saveBoost } from "./actions";

function Toggle({ name, checked, onChange, title, text }: { name: string; checked: boolean; onChange: (v: boolean) => void; title: string; text: string }) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" name={name} checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4" />
      <span>
        <b className="block">{title}</b>
        <span className="text-[13px] leading-6 text-muted">{text}</span>
      </span>
    </label>
  );
}

export function BoostForm({ initial }: { initial: Boost }) {
  const [state, action] = useActionState(saveBoost, undefined);
  const [proof, setProof] = useState(initial.proof);
  const [names, setNames] = useState(initial.names);
  const [upsell, setUpsell] = useState(initial.upsell);
  return (
    <form action={action} className="space-y-5">
      <Toggle
        name="proof"
        checked={proof}
        onChange={setProof}
        title="إشعارات الطلبات الحية"
        text="إشعار صغير في زاوية المتجر من حين لآخر، مثل «طلب من أحمد في دمشق، قبل 4 دقائق»، وفي صفحة المنتج «يشاهد هذا المنتج الآن 3 أشخاص آخرين». تُبنى من طلباتك وزوارك الحقيقيين فقط: لا يظهر شيء ما لم توجد طلبات خلال آخر 7 أيام."
      />
      {proof && (
        <div className="ms-7">
          <Toggle
            name="names"
            checked={names}
            onChange={setNames}
            title="إظهار الاسم الأول للزبون"
            text="الاسم الأول فقط، دون رقم الهاتف أو العنوان. عند الإيقاف يظهر «طلب من زبون في حمص»."
          />
        </div>
      )}
      {!proof && <input type="hidden" name="names" value={names ? "on" : ""} />}
      <Toggle
        name="upsell"
        checked={upsell}
        onChange={setUpsell}
        title="اقتراحات من أقسام أخرى"
        text="في صفحة المنتج قسم «يكمّل طلبك»، وتحت السلة «قد تحتاج أيضاً». يختار المتجر تلقائياً منتجات من مجموعات أخرى: ما اشتراه زبائنك مع هذا المنتج، ثم الأكثر مبيعاً، ثم الأحدث."
      />
      <FormMessage state={state} />
      <SubmitButton>حفظ</SubmitButton>
    </form>
  );
}
