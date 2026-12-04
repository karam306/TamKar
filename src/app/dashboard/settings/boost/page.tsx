import Link from "next/link";
import { Card, PageHeader } from "@/components/admin-ui";
import { requireOwner } from "@/lib/auth";
import { storeBoost } from "@/lib/boost";
import { BoostForm } from "./form";

export default async function BoostPage() {
  const { store } = await requireOwner();
  return (
    <div className="space-y-4">
      <PageHeader title="أدوات زيادة المبيعات" back="/dashboard/settings" />
      <Card>
        <p className="mb-5 text-[13px] text-muted">
          أدوات تساعد الزائر على اتخاذ قرار الشراء. كلها مفعّلة تلقائياً، ويمكنك إيقاف أي منها. لعرض الأسعار بالدولار والليرة، اكتب سعر
          الصرف من{" "}
          <Link href="/dashboard/settings/currency" className="font-semibold text-[#005bd3] hover:underline">صفحة سعر الصرف</Link>.
        </p>
        <BoostForm initial={storeBoost(store)} />
      </Card>
    </div>
  );
}
