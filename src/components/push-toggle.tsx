"use client";

import { useEffect, useState } from "react";
import { pushPublicKey, removePushSubscription, savePushSubscription, sendTestPush } from "@/app/dashboard/push-actions";

/**
 * Bell in the dashboard top bar: turns order notifications on or off for THIS device.
 * iPhone/iPad only allow notifications inside the installed app (iOS 16.4+), so there
 * the bell first explains how to install.
 */
type State = "loading" | "off" | "on" | "blocked" | "install-first" | "unsupported";

function toKey(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function deviceName() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "آيفون";
  if (/iPad/.test(ua)) return "آيباد";
  if (/Android/.test(ua)) return "أندرويد";
  if (/Windows/.test(ua)) return "ويندوز";
  if (/Macintosh/.test(ua)) return "ماك";
  return "جهاز";
}

export function PushToggle() {
  const [state, setState] = useState<State>("loading");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    const ua = navigator.userAgent;
    const apple = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (!supported) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the device once after mount
      setState(apple && !standalone ? "install-first" : "unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setState("blocked");
      return;
    }
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => setState(sub ? "on" : "off"))
      .catch(() => setState("unsupported"));
  }, []);

  if (state === "loading" || state === "unsupported") return null;

  async function turnOn() {
    setBusy(true);
    setNote("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        setOpen(true);
        return;
      }
      const key = await pushPublicKey();
      if (!key) {
        setNote("الإشعارات غير جاهزة بعد على المنصة. حاول لاحقاً.");
        setOpen(true);
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(key) }));
      const res = await savePushSubscription(JSON.parse(JSON.stringify(sub)), deviceName());
      if (!res.ok) {
        setNote(res.error ?? "تعذّر التفعيل. حاول مرة أخرى.");
        setOpen(true);
        return;
      }
      setState("on");
      setNote("تم التفعيل. ستصلك الطلبات الجديدة على هذا الجهاز.");
      setOpen(true);
      await sendTestPush();
    } catch {
      setNote("تعذّر التفعيل. حاول مرة أخرى.");
      setOpen(true);
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
      setNote("");
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    const n = await sendTestPush().catch(() => 0);
    setNote(n ? "أُرسل إشعار تجريبي. يجب أن يظهر خلال ثوانٍ." : "لم يصل الإشعار. أوقف الإشعارات ثم فعّلها مرة أخرى.");
    setBusy(false);
  }

  const on = state === "on";
  const label = on ? "إشعارات الطلبات مفعّلة" : "تفعيل إشعارات الطلبات";

  return (
    <div className="relative">
      <button
        type="button"
        disabled={busy}
        onClick={() => (state === "off" ? turnOn() : setOpen((o) => !o))}
        title={label}
        aria-label={label}
        className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[13px] font-semibold leading-none text-white transition hover:bg-white/10 disabled:opacity-60 ${
          on ? "border-[#36fba1]/60" : "border-white/25"
        }`}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        <span className="hidden sm:inline">{on ? "الإشعارات" : "فعّل الإشعارات"}</span>
        {!on && state === "off" && <span className="absolute -top-0.5 -left-0.5 h-2 w-2 rounded-full bg-[#ffd3a8]" aria-hidden />}
      </button>

      {open && (
        <div className="card absolute left-0 z-40 mt-2 w-72 space-y-2 p-3 text-[13px] leading-6 text-text">
          {state === "on" && (
            <>
              <p className="font-semibold">✓ تصلك الطلبات الجديدة على هذا الجهاز.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={test} className="btn btn-outline !py-1 text-[13px]">
                  إرسال إشعار تجريبي
                </button>
                <button type="button" disabled={busy} onClick={turnOff} className="btn btn-outline !py-1 text-[13px]">
                  إيقاف
                </button>
              </div>
            </>
          )}
          {state === "off" && <p>الإشعارات متوقفة على هذا الجهاز.</p>}
          {state === "blocked" && (
            <>
              <p className="font-semibold">الإشعارات محظورة في المتصفح.</p>
              <p className="text-muted">
                اضغط رمز القفل بجانب عنوان الموقع، ثم «الأذونات»، واسمح بالإشعارات. بعدها حدّث الصفحة واضغط الجرس مرة أخرى.
              </p>
            </>
          )}
          {state === "install-first" && (
            <>
              <p className="font-semibold">على الآيفون تعمل الإشعارات داخل التطبيق فقط.</p>
              <p className="text-muted">
                ١. اضغط زر المشاركة في أسفل سفاري.
                <br />
                ٢. اختر «إضافة إلى الشاشة الرئيسية».
                <br />
                ٣. افتح كُن من الشاشة الرئيسية، ثم اضغط الجرس.
              </p>
            </>
          )}
          {note && <p className="rounded-lg bg-surface p-2">{note}</p>}
          <button type="button" onClick={() => setOpen(false)} className="text-muted underline">
            إغلاق
          </button>
        </div>
      )}
    </div>
  );
}
