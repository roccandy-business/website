"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ORDER_SUBTYPES, type OrderTypeId } from "./quoteBuilderShared";

const STORE = "designs";
const DAY = 24 * 60 * 60 * 1000;
type Fields = Record<string, string | boolean | number> & { categoryId: string };
type Draft<T extends Fields> = { expiresAt: number; fields: T };
type Categories = Partial<Record<OrderTypeId, string>>;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("roccandy-designer-v1", 1);
    const timeout = window.setTimeout(() => reject(new Error("Storage unavailable")), 3000);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE);
      store.createIndex("expiry", ["expiresAt", "categoryId"]);
    };
    request.onerror = () => {
      clearTimeout(timeout);
      reject(request.error);
    };
    request.onsuccess = () => {
      clearTimeout(timeout);
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

function loadDraft<T extends Fields>(db: IDBDatabase, type: OrderTypeId, template: T) {
  return new Promise<{ fields?: T; categories: Categories }>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const categories: Categories = {};
    const now = Date.now();
    // Read only the index for other designers, avoiding their potentially large uploads.
    const keys = store.index("expiry").openKeyCursor();
    keys.onsuccess = () => {
      const cursor = keys.result;
      if (!cursor) return;
      const [expires, id] = cursor.key as [number, string];
      const key = cursor.primaryKey as OrderTypeId;
      if (expires <= now) store.delete(key);
      else if (ORDER_SUBTYPES[key]?.some((sub) => sub.id === id)) categories[key] = id;
      cursor.continue();
    };
    const read = store.get(type);
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      const draft: Draft<T> | undefined = read.result;
      const fields = draft?.fields;
      const valid = fields && draft.expiresAt > now && fields.categoryId === categories[type]
        && Object.keys(template).every((key) => typeof fields[key] === typeof template[key]);
      resolve({ fields: valid ? fields : undefined, categories });
    };
  });
}

function writeDraft(db: IDBDatabase, type: OrderTypeId, fields?: Fields) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    if (fields) store.put({ categoryId: fields.categoryId, expiresAt: Date.now() + DAY, fields }, type);
    else store.delete(type);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

export function useDesignerDraft<T extends Fields>(
  type: OrderTypeId | null,
  fields: T,
  restore: (fields: T) => void,
) {
  const db = useRef<IDBDatabase | null>(null);
  const previous = useRef<T | null>(null);
  const pending = useRef<Promise<void> | null>(null);
  const [categories, setCategories] = useState<Categories>({});
  const [status, setStatus] = useState<"loading" | "empty" | "saved" | "failed" | "clearing">("loading");
  const getFields = useEffectEvent(() => fields);
  const apply = useEffectEvent(restore);

  useEffect(() => {
    if (!type) return;
    let active = true;
    const load = async () => {
      const connection = await openDatabase();
      if (!active) return connection.close();
      db.current = connection;
      const saved = await loadDraft(connection, type, getFields());
      if (!active) return;
      setCategories(saved.categories);
      // Explicit subtype links from the shop still open the requested variant.
      const matches = saved.fields && saved.fields.categoryId === getFields().categoryId;
      if (matches && saved.fields) apply(saved.fields);
      setStatus(matches ? "saved" : "empty");
    };
    void load().catch(() => { if (active) setStatus("failed"); });
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onShow);
    return () => {
      active = false;
      window.removeEventListener("pageshow", onShow);
      db.current?.close();
      db.current = null;
    };
  }, [type]);

  useEffect(() => {
    if (!type || !db.current || status === "loading" || status === "clearing") return;
    const last = previous.current;
    previous.current = fields;
    // Opening a designer is not an edit and must not renew its expiry.
    if (!last || !Object.keys(fields).some((key) => last[key] !== fields[key])) return;
    const write = writeDraft(db.current, type, fields);
    pending.current = write;
    void write.then(
      () => { if (pending.current === write) setStatus("saved"); },
      () => { if (pending.current === write) setStatus("failed"); },
    );
  });

  async function startOver() {
    if (!type || !window.confirm("Clear this design and start over? Your other designs and cart will stay as they are.")) return;
    setStatus("clearing");
    pending.current = null;
    try {
      if (db.current) await writeDraft(db.current, type);
      window.location.reload();
    } catch {
      setStatus("failed");
    }
  }

  return { status, categories, startOver, pending };
}
