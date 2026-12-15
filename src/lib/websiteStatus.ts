import "server-only";
import { unstable_cache } from "next/cache";

const WEBSITE_URL = "https://roccandy.com.au";

export type PublicWebsiteStatus = {
  online: boolean;
  checkedAt: string;
};

/** A lightweight, external check of the public production homepage. */
export const getPublicWebsiteStatus = unstable_cache(
  async (): Promise<PublicWebsiteStatus> => {
    const checkedAt = new Date().toISOString();
    try {
      const response = await fetch(WEBSITE_URL, {
        signal: AbortSignal.timeout(5_000),
      });
      return { online: response.ok, checkedAt };
    } catch {
      return { online: false, checkedAt };
    }
  },
  ["public-website-status-v1"],
  { revalidate: 60 },
);
