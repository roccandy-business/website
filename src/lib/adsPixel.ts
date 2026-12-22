export const ADS_PIXEL_ID = "6FiJjVq8nSCUgSeNbXzGkA";

type Pixel = ((...args: unknown[]) => void) & { q?: IArguments[] };
declare global {
  interface Window {
    oaiq?: Pixel;
  }
}

export function measureAdEvent(
  event: string,
  data: Record<string, unknown>,
  eventId?: string,
) {
  if (
    typeof window === "undefined" ||
    !window.location ||
    window.location.pathname.startsWith("/admin")
  )
    return;
  try {
    if (!window.oaiq) {
      const queue: Pixel = function () {
        // The SDK drains arguments objects from the installation queue.
        // eslint-disable-next-line prefer-rest-params
        queue.q!.push(arguments);
      };
      queue.q = [];
      window.oaiq = queue;
      queue("init", {
        pixelId: ADS_PIXEL_ID,
        debug: process.env.NODE_ENV === "development",
      });
      const script = document.createElement("script");
      script.async = true;
      script.src = "https://bzrcdn.openai.com/sdk/oaiq.min.js";
      document.head.appendChild(script);
    }
    if (eventId) window.oaiq("measure", event, data, { event_id: eventId });
    else window.oaiq("measure", event, data);
  } catch {
    // An unavailable advertising SDK must never interrupt checkout.
  }
}
