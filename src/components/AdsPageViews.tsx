"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { measureAdEvent } from "@/lib/adsPixel";

export function AdsPageViews() {
  const path = usePathname();
  const previous = useRef("");
  useEffect(() => {
    if (!path || path.startsWith("/admin") || previous.current === path) return;
    previous.current = path;
    measureAdEvent("page_viewed", {
      type: "contents",
      contents: [{ id: path, content_type: "page" }],
    });
    if (path === "/design")
      measureAdEvent("contents_viewed", {
        type: "contents",
        contents: [{ id: "candy-designer", content_type: "product" }],
      });
  }, [path]);
  return null;
}
