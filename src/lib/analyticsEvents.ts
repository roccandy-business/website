"use client";
import { measureAdEvent } from "./adsPixel";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export type AnalyticsItem = {
  item_id: string;
  item_name: string;
  item_category?: string;
  item_variant?: string;
  item_brand?: string;
  price?: number;
  quantity?: number;
  pack_count?: number;
};

type EcommercePayload = {
  currency?: string;
  value?: number;
  transaction_id?: string;
  tax?: number;
  shipping?: number;
  items?: AnalyticsItem[];
};

const PURCHASE_TRACKED_STORAGE_KEY = "roccandy-tracked-purchases";

function roundMoney(value: number | undefined) {
  if (!Number.isFinite(value)) return undefined;
  return Math.round((value ?? 0) * 100) / 100;
}

function stripUndefined<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as Partial<T>;
}

function normalizeEcommercePayload(payload: EcommercePayload) {
  return stripUndefined({
    ...payload,
    value: roundMoney(payload.value),
    tax: roundMoney(payload.tax),
    shipping: roundMoney(payload.shipping),
    items: payload.items?.map((item) => ({
      ...stripUndefined({
        ...item,
        price: roundMoney(item.price),
        quantity: item.quantity ?? 1,
      }),
    })),
  });
}

function dispatchEvent(name: string, payload: EcommercePayload, eventId?: string) {
  if (typeof window === "undefined") return;
  const normalized = normalizeEcommercePayload(payload);
  const event = new Map([
    ["view_item", "contents_viewed"],
    ["add_to_cart", "items_added"],
    ["begin_checkout", "checkout_started"],
    ["purchase", "order_created"],
  ]).get(name);
  if (event)
    measureAdEvent(
      event,
      {
        type: "contents",
        ...(normalized.value == null
          ? {}
          : {
              amount: Math.round(normalized.value * 100),
              currency: normalized.currency || "AUD",
            }),
        contents: payload.items?.map((item) => ({
          id: item.item_id,
          content_type: "product",
          quantity: item.quantity ?? 1,
        })),
      },
      eventId ?? payload.transaction_id,
    );
  window.dataLayer = Array.isArray(window.dataLayer) ? window.dataLayer : [];
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({
    event: name,
    ecommerce: normalized,
  });
}

function dispatchMarketingEvent(
  name: string,
  payload: Record<string, string | number | boolean | undefined>,
) {
  if (typeof window === "undefined") return;
  const normalized = stripUndefined(payload);
  window.dataLayer = Array.isArray(window.dataLayer) ? window.dataLayer : [];
  window.dataLayer.push({
    event: name,
    ...normalized,
  });
}

function readTrackedPurchases() {
  if (typeof window === "undefined") return new Set<string>();
  try {
    const raw = window.sessionStorage.getItem(PURCHASE_TRACKED_STORAGE_KEY);
    if (!raw) return new Set<string>();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set<string>();
  }
}

function writeTrackedPurchases(values: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      PURCHASE_TRACKED_STORAGE_KEY,
      JSON.stringify(Array.from(values)),
    );
  } catch {
    /* Storage may be disabled. */
  }
}

export function trackAddToCart(payload: {
  currency?: string;
  value?: number;
  items: AnalyticsItem[];
}) {
  dispatchEvent("add_to_cart", payload);
}

export function trackViewItem(payload: {
  currency?: string;
  value?: number;
  items: AnalyticsItem[];
}) {
  dispatchEvent("view_item", payload);
}

export function trackBeginCheckout(payload: {
  currency?: string;
  value?: number;
  items: AnalyticsItem[];
}, eventId?: string) {
  dispatchEvent("begin_checkout", payload, eventId);
  if (!eventId || typeof window === "undefined" || window.location?.pathname !== "/checkout") return;
  void fetch("/api/checkout/started", {
    method: "POST",
    headers: { "X-Checkout-Event-Id": eventId },
    keepalive: true,
    credentials: "omit",
    referrerPolicy: "origin",
  }).catch(() => {
    // Checkout must still work when tracking is blocked.
  });
}

export function trackEnquiryFormStart(payload: {
  leadType: string;
  sourcePage: string;
}) {
  dispatchMarketingEvent("enquiry_form_start", {
    lead_type: payload.leadType,
    source_page: payload.sourcePage,
  });
}

export function trackGenerateLead(payload: {
  leadType: string;
  sourcePage: string;
}) {
  measureAdEvent("lead_created", { type: "customer_action" });
  dispatchMarketingEvent("generate_lead", {
    lead_type: payload.leadType,
    source_page: payload.sourcePage,
  });
}

export function trackPurchaseOnce(payload: {
  transactionId: string;
  currency?: string;
  value?: number;
  tax?: number;
  shipping?: number;
  items: AnalyticsItem[];
}) {
  const tracked = readTrackedPurchases();
  if (tracked.has(payload.transactionId)) return;

  dispatchEvent("purchase", {
    transaction_id: payload.transactionId,
    currency: payload.currency,
    value: payload.value,
    tax: payload.tax,
    shipping: payload.shipping,
    items: payload.items,
  });

  tracked.add(payload.transactionId);
  writeTrackedPurchases(tracked);
}
