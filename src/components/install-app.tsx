"use client";

import { useEffect, useState } from "react";

/**
 * Makes the merchant dashboard an installable app (PWA).
 * - Registers the service worker (public/sw.js).
 * - Android / Chrome / Edge: shows "تثبيت التطبيق", which opens the browser's install window.
 * - iPhone / iPad (Safari has no install window): the button explains the two taps needed.
 * - Hidden when the dashboard is already opened as the installed app.
 */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [tip, setTip] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    }
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return;

    const ua = navigator.userAgent;
    const apple = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the device once after mount
    if (apple) setIos(true);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallEvent);
    };
    const onInstalled = () => setPrompt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!prompt && !ios) return null;

  async function install() {
    if (prompt) {
      await prompt.prompt();
      await prompt.userChoice;
      setPrompt(null);
    } else {
      setTip((t) => !t);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={install}
        title="تثبيت التطبيق"
        aria-label="تثبيت التطبيق"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/25 px-2.5 py-1.5 text-[13px] font-semibold leading-none text-white transition hover:bg-white/10"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3v12" />
          <path d="m7 10 5 5 5-5" />
          <path d="M5 21h14" />
        </svg>
        <span className="hidden sm:inline">تثبيت التطبيق</span>
      </button>
      {tip && (
        <div className="card absolute left-0 z-40 mt-2 w-64 p-3 text-[13px] leading-6 text-text">
          <p className="mb-1 font-semibold">ثبّت لوحة كُن على هاتفك</p>
          <p>
            ١. اضغط زر المشاركة في أسفل متصفح سفاري.
            <br />
            ٢. اختر «إضافة إلى الشاشة الرئيسية».
          </p>
          <button type="button" onClick={() => setTip(false)} className="mt-2 text-muted underline">
            إغلاق
          </button>
        </div>
      )}
    </div>
  );
}
