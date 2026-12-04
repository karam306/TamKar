import { Card, PageHeader } from "@/components/admin-ui";
import { requireOwner } from "@/lib/auth";
import { liveFx, type Fx } from "@/lib/fx";
import { FxForm } from "./form";

export default async function CurrencyPage() {
  const { store } = await requireOwner();
  const rate = store.currency === "USD" ? liveFx(store) : savedRate(store);
  return (
    <div className="space-y-4">
      <PageHeader title="سعر الصرف" back="/dashboard/settings" />
      <Card>
        <p className="mb-4 text-[13px] text-muted">
          {store.currency === "USD"
            ? "أسعار منتجاتك محفوظة بالدولار. اكتب سعر الدولار اليوم مرة واحدة، فتتحول أسعار كل المنتجات إلى الليرة دفعة واحدة، ويصل الطلب إلى واتساب بالليرة. يحتفظ كل طلب بسعر الصرف الذي طُلب به، فلا تتغير فواتير الطلبات السابقة عند تغيير السعر."
            : "أسعار منتجاتك بالليرة السورية. اكتب سعر الدولار اليوم ليظهر في أعلى المتجر زر يتيح للزبون رؤية الأسعار بالدولار تقريباً. يبقى الطلب بالليرة كما هو."}
        </p>
        {rate?.updated_at && (
          <p className="mb-4 text-[13px]">
            آخر تحديث:{" "}
            {new Intl.DateTimeFormat("ar-SY", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Damascus" }).format(new Date(rate.updated_at))}
          </p>
        )}
        <FxForm fx={rate} sample={store.currency === "USD" ? 10 : 1000} base={store.currency === "USD" ? "USD" : "SYP"} />
      </Card>
    </div>
  );
}

/** Pound stores: the saved rate for the "$" switch (liveFx is for dollar stores only). */
function savedRate(store: { shipping?: { fx?: Fx | null } | null }): Fx | null {
  const fx = store.shipping?.fx;
  return fx && Number(fx.rate) > 0 ? { ...fx, rate: Number(fx.rate), toggle: fx.toggle !== false } : null;
}
