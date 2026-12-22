import { designFromOrder, newDesignLayer } from "./candyDesign";
import { candyDesignSvg } from "./candyDesignExport";
import { safePreviewLogoSource } from "./previewImage";
import sharp from "sharp";

type LegacyCandyPreviewOrder = Record<string, unknown>;

const value = (input: unknown, fallback = "") =>
  typeof input === "string" && input.trim() ? input.trim() : fallback;

// Resends run in a Next server action. Use the server renderer and bundled
// glyph outlines, never a client component or browser-only SVG text paths.
export async function legacyCandyPreviewPng(order: LegacyCandyPreviewOrder) {
  const categoryId = value(order.category_id).toLowerCase();
  const designType = value(order.design_type).toLowerCase();
  const branded = categoryId === "branded" || designType === "branded";
  let logoUrl: string | undefined;
  if (branded) {
    const raw = value(order.logo_url);
    try {
      let bytes: Buffer;
      if (safePreviewLogoSource(raw))
        bytes = Buffer.from(raw.split(",")[1], "base64");
      else {
        const url = new URL(raw);
        const storage = new URL(
          process.env.NEXT_PUBLIC_SUPABASE_URL ||
            process.env.SUPABASE_URL ||
            "",
        );
        if (
          url.origin !== storage.origin ||
          !url.pathname.startsWith("/storage/v1/object/")
        )
          return null;
        const response = await fetch(url, {
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        });
        if (
          !response.ok ||
          !response.headers.get("content-type")?.startsWith("image/")
        )
          return null;
        bytes = Buffer.from(await response.arrayBuffer());
      }
      if (bytes.length > 10_000_000) return null;
      const png = await sharp(bytes, { limitInputPixels: 36000000 })
        .rotate()
        .resize(900, 900, { fit: "inside" })
        .png()
        .toBuffer();
      logoUrl = "data:image/png;base64," + png.toString("base64");
    } catch {
      return null;
    }
  }

  const jacket =
    `${value(order.jacket_type)} ${value(order.jacket)}`.toLowerCase();
  const wedding = [categoryId, designType].find((id) => id.startsWith("weddings"));
  const sourceText = value(order.design_text, value(order.title));
  const colour = value(order.jacket_color_one, "#b7b7b7");
  const textColour = value(order.text_color, "#b7b7b7");
  const design = designFromOrder({
    category_id: wedding || categoryId || designType,
    design_text: wedding ? sourceText.replace(/\+/g, "♥") : sourceText,
    jacket,
    jacket_color_one: colour,
    jacket_color_two: value(order.jacket_color_two, colour),
    candy_fill_color: order.candy_fill_color,
    pinstripe_color: order.pinstripe_color,
    text_color: textColour,
    heart_color: value(order.heart_color, textColour),
  });
  if (logoUrl) {
    design.layers = [{ ...newDesignLayer("image", "artwork"), image: logoUrl }];
  }
  const svg = await candyDesignSvg(design, { view: "three-dimensional" });
  const markup = svg.replace(
    /<image href=/g,
    '<image xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href=',
  );
  return sharp(Buffer.from(markup))
    .resize(1418, 1040)
    .flatten({ background: "#ffffff" })
    .png()
    .toBuffer();
}
