"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type Widget = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};

export function EnquiryCheck({ sitekey }: { sitekey: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!ready || !container.current) return;
    const widget = (window as Window & { turnstile?: Widget }).turnstile;
    if (!widget) return;
    const id = widget.render(container.current, {
      sitekey,
      action: "enquiry",
      size: "flexible",
      "refresh-expired": "auto",
      callback: () => setFailed(false),
      "error-callback": () => setFailed(true),
    });
    return () => widget.remove(id);
  }, [ready, sitekey]);

  return (
    <div>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)}
        onError={() => setFailed(true)}
      />
      <div ref={container} />
      {failed && (
        <p role="alert">Security check unavailable. Refresh the page or call 0414 519 211.</p>
      )}
    </div>
  );
}
