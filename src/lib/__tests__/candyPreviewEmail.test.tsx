import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { legacyCandyPreviewPng } from "@/lib/candyPreviewEmail";

// A normal Vitest import would let a server action call a client component.
vi.mock("@/app/quote/CandyPreview", () => ({
  CandyPreview: () => { throw new Error("Client-only preview called on server"); },
}));

describe("legacy email candy preview", () => {
  it("rasterizes the faceted site candy preview for a legacy custom-text order", async () => {
    const image = await legacyCandyPreviewPng({
      category_id: "custom-1-6",
      design_text: "SETS",
      jacket: "two_colour_pinstripe",
      jacket_color_one: "#ff0000",
      jacket_color_two: "#ffffff",
      candy_fill_color: "#ffffff",
      pinstripe_color: "#000000",
      text_color: "#000000",
    });

    expect(image).not.toBeNull();
    await expect(sharp(image!).metadata()).resolves.toMatchObject({ format: "png", width: 1418, height: 1040 });
  });

  it("renders both wedding names and the 3D body without a browser capture", async () => {
    const png = await legacyCandyPreviewPng({
      category_id: "weddings-both-names",
      design_text: "EXAMPLE ❤️ SAMPLE",
      jacket: "two_colour_pinstripe",
      jacket_color_one: "#ff9861", jacket_color_two: "#70baff",
      text_color: "#660000", heart_color: "#e83b55",
    });
    const { data, info } = await sharp(png!).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let top = 0, bottom = 0, body = 0;
    for (let i = 0; i < data.length; i += 3) {
      const x = (i / 3) % info.width;
      const y = Math.floor(i / 3 / info.width);
      if (x > 1000 && data[i] < 150 && data[i + 2] > 200) body++;
      if (data[i] === 102 && !data[i + 1] && !data[i + 2]) {
        if (y < 420) top++;
        if (y > 620) bottom++;
      }
    }
    expect(Math.min(top, bottom, body)).toBeGreaterThan(500);
  });

  it("omits the preview when branded artwork is unavailable", async () => {
    await expect(legacyCandyPreviewPng({ category_id: "branded" })).resolves.toBeNull();
  });
});
