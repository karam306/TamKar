"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { LiveNote } from "@/app/api/live/route";
import { useStore } from "./store-context";

/**
 * Small notes in the corner of the store, built only from real data:
 * recent orders ("طلب من لمى في حمص") and, on a product page, how many other
 * visitors have it open right now. Calm by design: a few notes per visit, each
 * for a few seconds, never on the cart page, and the customer can close them.
 */
const FIRST_DELAY = 7000;
const GAP = 22000;
const SHOW_FOR = 6500;
const MAX_PER_VISIT = 5;

type Shown =
  | { kind: "order"; note: LiveNote }
  | { kind: "viewers"; count: number };

function session<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function setSession(key: string, value: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function visitorId(): string {
  try {
    let v = localStorage.getItem("kv");
    if (!v) {
      v = Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem("kv", v);
    }
    return v;
  } catch {
    return "";
  }
}

/** Arabic counting for "N minutes / hours ago". */
export function agoText(min: number): string {
  const unit = (n: number, one: string, two: string, few: string, many: string) =>
    n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`;
  if (min < 1) return "قبل لحظات";
  if (min < 60) return `قبل ${unit(min, "دقيقة", "دقيقتين", "دقائق", "دقيقة")}`;
  const h = Math.round(min / 60);
  if (h < 24) return `قبل ${unit(h, "ساعة", "ساعتين", "ساعات", "ساعة")}`;
  const d = Math.round(h / 24);
  return d === 1 ? "أمس" : `قبل ${unit(d, "يوم", "يومين", "أيام", "يوماً")}`;
}

function viewersText(n: number): string {
  if (n === 2) return "يشاهد هذا المنتج الآن شخصان آخران";
  if (n <= 10) return `يشاهد هذا المنتج الآن ${n} أشخاص آخرين`;
  return `يشاهد هذا المنتج الآن ${n} شخصاً آخر`;
}

export function LiveProof() {
  const { slug, base, boost } = useStore();
  const path = usePathname();
  const [shown, setShown] = useState<Shown | null>(null);
  const [leaving, setLeaving] = useState(false);
  const queue = useRef<LiveNote[]>([]);
  const viewers = useRef<{ product: string; count: number } | null>(null);
  const timers = useRef<number[]>([]);
  const on = Boolean(boost?.proof);

  const productId = path.match(/\/p\/([0-9a-z-]{4,40})\/?$/i)?.[1] ?? null;
  const onCart = path.endsWith("/cart");

  // Recent orders: fetched once per visit, then shown one at a time.
  useEffect(() => {
    if (!on) return;
    const key = `lp:${slug}`;
    const cached = session<{ at: number; list: LiveNote[] } | null>(key, null);
    if (cached && Date.now() - cached.at < 5 * 60 * 1000) {
      queue.current = cached.list;
      return;
    }
    const ctrl = new AbortController();
    fetch(`/api/live?s=${encodeURIComponent(slug)}&r=1`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((j: { recent?: LiveNote[] }) => {
        const list = (j.recent ?? []).sort(() => Math.random() - 0.5);
        queue.current = list;
        setSession(key, { at: Date.now(), list });
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [on, slug]);

  // Product page: tell the server this visitor is here, every 45 seconds while visible.
  useEffect(() => {
    if (!on || !productId) return;
    const v = visitorId();
    if (!v) return;
    let stop = false;
    const ping = () => {
      if (document.visibilityState !== "visible") return;
      fetch(`/api/live?s=${encodeURIComponent(slug)}&p=${productId}&v=${v}`)
        .then((r) => r.json())
        .then((j: { viewers?: number }) => {
          if (!stop) viewers.current = { product: productId, count: Number(j.viewers) || 0 };
        })
        .catch(() => {});
    };
    ping();
    const t = window.setInterval(ping, 45000);
    return () => {
      stop = true;
      window.clearInterval(t);
      viewers.current = null;
    };
  }, [on, slug, productId]);

  // The loop that shows a note now and then.
  useEffect(() => {
    if (!on || onCart) return;
    const off = `lpoff:${slug}`;
    const count = `lpn:${slug}`;
    if (session(off, false)) return;

    const next = () => {
      if (session<number>(count, 0) >= MAX_PER_VISIT || document.visibilityState !== "visible") return schedule(GAP);
      let item: Shown | null = null;
      const vw = viewers.current;
      const seen = session<string[]>(`lpv:${slug}`, []);
      if (vw && vw.product === productId && vw.count >= 2 && !seen.includes(vw.product)) {
        item = { kind: "viewers", count: vw.count };
        setSession(`lpv:${slug}`, [...seen, vw.product]);
      } else if (queue.current.length) {
        const note = queue.current.find((n) => n.productId !== productId) ?? queue.current[0];
        queue.current = [...queue.current.filter((n) => n !== note), note];
        item = { kind: "order", note };
      }
      if (item) {
        setSession(count, session<number>(count, 0) + 1);
        setLeaving(false);
        setShown(item);
        timers.current.push(window.setTimeout(() => setLeaving(true), SHOW_FOR));
        timers.current.push(window.setTimeout(() => setShown(null), SHOW_FOR + 400));
      }
      schedule(GAP);
    };
    const schedule = (ms: number) => {
      timers.current.push(window.setTimeout(next, ms));
    };
    schedule(FIRST_DELAY);
    const all = timers.current;
    return () => {
      all.forEach((t) => window.clearTimeout(t));
      timers.current = [];
    };
  }, [on, onCart, slug, productId]);

  if (!on || !shown || onCart) return null;

  const close = () => {
    setSession(`lpoff:${slug}`, true);
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setShown(null);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={`live-proof fixed left-3 top-[4.75rem] z-40 w-[min(20rem,calc(100vw-1.5rem))] md:bottom-5 md:left-5 md:top-auto ${leaving ? "live-proof-out" : ""}`}
    >
      <div className="relative flex items-center gap-3 rounded-theme border border-black/10 bg-bg p-2.5 pe-8 shadow-lg">
        {shown.kind === "order" ? (
          <Link href={`${base}/p/${shown.note.productId}`} className="flex min-w-0 flex-1 items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shown.note.image || "/demo/k1.svg"} alt="" className="h-14 w-14 shrink-0 rounded-lg bg-surface object-cover" />
            <span className="min-w-0 text-sm leading-5">
              <span className="block truncate font-semibold">{shown.note.title}</span>
              <span className="block truncate text-muted">
                طلب من {shown.note.name ?? "زبون"}
                {shown.note.city ? ` في ${shown.note.city}` : ""}
              </span>
              <span className="block text-xs text-muted">{agoText(shown.note.ago)}</span>
            </span>
          </Link>
        ) : (
          <span className="flex items-center gap-3 text-sm leading-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </span>
            <span className="font-medium">{viewersText(shown.count)}</span>
          </span>
        )}
        <button
          type="button"
          onClick={close}
          aria-label="إخفاء هذه الإشعارات"
          className="absolute end-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-text"
        >
          ×
        </button>
      </div>
    </div>
  );
}
